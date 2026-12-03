"""Build site/data.json from King County Metro's public GTFS feeds.

Live part:   GTFS-realtime vehicle positions + trip updates (public S3, no key).
Static part: GTFS schedule zip (route numbers, headsigns, stop names).

Usage: python scripts/build_data.py --static gtfs.zip --out site/data.json
"""
import argparse
import os, csv, io, json, math, sys, time, urllib.request, zipfile

from google.transit import gtfs_realtime_pb2

VP_URL = "https://s3.amazonaws.com/kcm-alerts-realtime-prod/vehiclepositions.pb"
TU_URL = "https://s3.amazonaws.com/kcm-alerts-realtime-prod/tripupdates.pb"

# Seattle city limits, roughly. Buses outside are skipped so rounds stay in town.
BBOX = (47.49, -122.44, 47.74, -122.24)  # south, west, north, east
MAX_AGE = 300  # seconds; drop vehicles that have not reported recently


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "catch-the-bus-prototype"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def feed(url):
    f = gtfs_realtime_pb2.FeedMessage()
    f.ParseFromString(fetch(url))
    return f


def read_csv(z, name):
    with z.open(name) as fh:
        return list(csv.DictReader(io.TextIOWrapper(fh, "utf-8-sig")))


def bearing(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def compass(deg):
    names = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
    return names[int((deg + 22.5) // 45) % 8]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--static", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    z = zipfile.ZipFile(a.static)
    routes = {r["route_id"]: r for r in read_csv(z, "routes.txt")}
    trips = {t["trip_id"]: t for t in read_csv(z, "trips.txt")}
    stops = {s["stop_id"]: s for s in read_csv(z, "stops.txt")}

    vp, tu = feed(VP_URL), feed(TU_URL)
    now = vp.header.timestamp or int(time.time())

    upcoming = {}
    for e in tu.entity:
        if e.HasField("trip_update"):
            upcoming[e.trip_update.trip.trip_id] = list(e.trip_update.stop_time_update)

    buses = []
    for e in vp.entity:
        if not e.HasField("vehicle"):
            continue
        v = e.vehicle
        lat, lon = v.position.latitude, v.position.longitude
        if not (BBOX[0] <= lat <= BBOX[2] and BBOX[1] <= lon <= BBOX[3]):
            continue
        if v.timestamp and now - v.timestamp > MAX_AGE:
            continue
        route = routes.get(v.trip.route_id)
        if not route or not route.get("route_short_name"):
            continue
        trip = trips.get(v.trip.trip_id, {})
        seq = v.current_stop_sequence
        nxt = []
        for u in upcoming.get(v.trip.trip_id, []):
            if u.stop_sequence >= seq and u.stop_id in stops:
                s = stops[u.stop_id]
                nxt.append([s["stop_name"], round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5)])
            if len(nxt) == 4:
                break
        if not nxt and v.stop_id in stops:
            s = stops[v.stop_id]
            nxt.append([s["stop_name"], round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5)])
        if not nxt:
            continue
        late = None  # minutes behind schedule at the next stop (negative = early), when Metro reports it
        for u in upcoming.get(v.trip.trip_id, []):
            if u.stop_sequence >= seq:
                ev = u.arrival if u.HasField("arrival") else (u.departure if u.HasField("departure") else None)
                if ev is not None and ev.HasField("delay"):
                    late = round(ev.delay / 60)
                break
        far = nxt[min(len(nxt) - 1, 2)]
        heading = bearing(lat, lon, far[1], far[2]) if (far[1], far[2]) != (round(lat, 5), round(lon, 5)) else None
        buses.append({
            "id": v.vehicle.id or e.id,
            "route": route["route_short_name"].strip(),
            "desc": (route.get("route_desc") or "").strip(),
            "to": (trip.get("trip_headsign") or "").strip(),
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "heading": None if heading is None else round(heading),
            "dir": None if heading is None else compass(heading),
            "stops": nxt,
            "late": late,
            "seen": v.timestamp or now,
        })

    out = {
        "generated": int(time.time()),
        "feedTime": now,
        "source": "King County Metro GTFS-realtime",
        "routes": sorted({r["route_short_name"].strip() for r in routes.values() if r.get("route_short_name")}),
        "buses": buses,
    }
    with open(a.out, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    write_arrivals(os.path.dirname(os.path.abspath(a.out)), z, routes, trips, stops, tu, vp, now)
    print(f"{len(buses)} buses in Seattle, {len(out['routes'])} routes, feed time {now}")
    for b in buses[:4]:
        print("  sample:", json.dumps(b))
    good = sum(1 for b in buses if b["heading"] is not None and len(b["stops"]) >= 2 and b["to"])
    print(f"  {good} buses have a heading, 2+ next stops and a headsign")
    if not buses:
        sys.exit("no buses found; refusing to publish an empty game")


SHARDS = 32


def shard(stop_id):
    # Same as the app: add up the letters of the stop id
    return sum(ord(c) for c in stop_id) % SHARDS


def write_arrivals(folder, z, routes, trips, stops, tu, vp, now):
    """Predicted bus arrivals at every stop for the next 60 minutes, split into small files so a phone only loads one.
    Metro's live feed gives each bus's delay; the schedule (stop_times.txt) gives every stop it still has to visit,
    so arrival = scheduled time + that delay (or Metro's own prediction when it gives one).
    Also writes the list of stops (id, name, lat, lon) once."""
    from zoneinfo import ZoneInfo
    from datetime import datetime
    tz = ZoneInfo("America/Los_Angeles")
    seq_now = {}
    for e in vp.entity:
        if e.HasField("vehicle") and e.vehicle.trip.trip_id:
            seq_now[e.vehicle.trip.trip_id] = e.vehicle.current_stop_sequence
    active = {}
    for e in tu.entity:
        if not e.HasField("trip_update"):
            continue
        t = e.trip_update
        tid = t.trip.trip_id
        if not tid or tid not in trips:
            continue
        delay, exact, first = None, {}, None
        for u in t.stop_time_update:
            ev = u.arrival if u.HasField("arrival") else (u.departure if u.HasField("departure") else None)
            if ev is None:
                continue
            if first is None:
                first = u.stop_sequence
            if delay is None and ev.HasField("delay"):
                delay = ev.delay
            if ev.time:
                exact[u.stop_sequence] = int(ev.time)
        day = t.trip.start_date or datetime.fromtimestamp(now, tz).strftime("%Y%m%d")
        base = int(datetime(int(day[:4]), int(day[4:6]), int(day[6:8]), tzinfo=tz).timestamp())
        active[tid] = {"delay": delay or 0, "exact": exact, "from": seq_now.get(tid, first or 0), "base": base, "late": None if delay is None else round(delay / 60)}
    # Buses on the road without a live prediction: use the schedule for the stops they still have to visit
    for e in vp.entity:
        if not e.HasField("vehicle"):
            continue
        v = e.vehicle
        tid = v.trip.trip_id
        if not tid or tid in active or tid not in trips:
            continue
        day = v.trip.start_date or datetime.fromtimestamp(now, tz).strftime("%Y%m%d")
        base = int(datetime(int(day[:4]), int(day[4:6]), int(day[6:8]), tzinfo=tz).timestamp())
        active[tid] = {"delay": 0, "exact": {}, "from": v.current_stop_sequence or 0, "base": base, "late": None}
    by_stop = {}
    with z.open("stop_times.txt") as fh:
        rd = csv.reader(io.TextIOWrapper(fh, encoding="utf-8-sig"))
        head = next(rd)
        ti, si, se, ar, de = (head.index(c) for c in ("trip_id", "stop_id", "stop_sequence", "arrival_time", "departure_time"))
        for row in rd:
            a = active.get(row[ti])
            if a is None:
                continue
            seq = int(row[se])
            if seq < a["from"]:
                continue
            when = a["exact"].get(seq)
            if when is None:
                hms = row[ar] or row[de]
                if not hms:
                    continue
                h, m, s2 = (int(x) for x in hms.split(":"))
                when = a["base"] + h * 3600 + m * 60 + s2 + a["delay"]
            if not (now - 60 <= when <= now + 60 * 60):
                continue
            trip = trips[row[ti]]
            route = routes.get(trip.get("route_id", ""), {})
            name = (route.get("route_short_name") or "").strip()
            if not name:
                continue
            by_stop.setdefault(row[si], []).append([name, (trip.get("trip_headsign") or "").strip(), int(when), a["late"]])
    files = {}
    for sid, lst in by_stop.items():
        lst.sort(key=lambda r: r[2])
        files.setdefault(shard(sid), {})[sid] = lst[:8]
    os.makedirs(os.path.join(folder, "arrivals"), exist_ok=True)
    for n in range(SHARDS):
        with open(os.path.join(folder, "arrivals", f"{n}.json"), "w") as fh:
            json.dump({"t": int(now), "stops": files.get(n, {})}, fh, separators=(",", ":"))
    keep = [[sid, s["stop_name"].strip(), round(float(s["stop_lat"]), 5), round(float(s["stop_lon"]), 5)]
            for sid, s in stops.items() if s.get("stop_lat") and s.get("stop_lon") and s.get("location_type", "0") in ("", "0")]
    with open(os.path.join(folder, "stops.json"), "w") as fh:
        json.dump({"stops": keep}, fh, separators=(",", ":"))
    tu_n = sum(1 for e in tu.entity if e.HasField("trip_update"))
    print(f"arrivals for {len(by_stop)} stops from {len(active)} live trips ({tu_n} trip updates, {len(seq_now)} buses), {len(keep)} stops listed")


if __name__ == "__main__":
    main()
