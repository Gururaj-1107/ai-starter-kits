import csv
import math
from io import StringIO
import folium
from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from dashboard import dashboard, run


def distance(a, b):
    x, y, u, v = map(math.radians, (*a[:2], *b[:2]))
    h = math.sin((u-x)/2)**2 + math.cos(x)*math.cos(u)*math.sin((v-y)/2)**2
    return round(12742000 * math.asin(math.sqrt(min(1, h))))


def analyze(data):
    rows = list(csv.reader(StringIO(data.decode("utf-8-sig"))))
    if not 3 <= len(rows) <= 42 or rows[0] != ["lat","lon","load"]:
        raise ValueError
    points = [(float(x), float(y), int(z)) for x,y,z in rows[1:]]
    if points[0][2] or any(not (-85 <= x <= 85 and -180 <= y <= 180 and 1 <= z <= 10)
                           for x,y,z in points[1:]):
        raise ValueError
    if not (-85 <= points[0][0] <= 85 and -180 <= points[0][1] <= 180):
        raise ValueError
    manager = pywrapcp.RoutingIndexManager(len(points), 2, 0)
    model = pywrapcp.RoutingModel(manager)
    idx = manager.IndexToNode
    cost = model.RegisterTransitCallback(lambda i,j: distance(points[idx(i)],points[idx(j)]))
    model.SetArcCostEvaluatorOfAllVehicles(cost)
    loads = model.RegisterUnaryTransitCallback(lambda i: points[idx(i)][2])
    model.AddDimensionWithVehicleCapacity(loads,0,[10,10],True,"Load")
    for i in range(1,len(points)):
        model.AddDisjunction([manager.NodeToIndex(i)], 2000000000)
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.solution_limit = 200
    params.time_limit.seconds = 2
    solution = model.SolveWithParameters(params)
    if not solution:
        raise ValueError
    routes = []
    for vehicle in range(2):
        i = model.Start(vehicle)
        route = [0]
        while not model.IsEnd(i):
            i = solution.Value(model.NextVar(i))
            route.append(idx(i))
        routes.append(route)
    missing = sorted(set(range(len(points))).difference(*routes))

    def km(paths):
        return sum(distance(points[a],points[b]) for path in paths for a,b in zip(path,path[1:]))/1000

    baseline = [sorted(path[:-1])+[0] for path in routes]
    body = f"<h2>Dispatch plan</h2>{km(routes):.2f} km · Input order on same vehicles {km(baseline):.2f} km"
    body += "<p>Unassigned stop IDs: " + (", ".join(map(str,missing)) or "none") + "</p>"
    chart = '<svg role="img" aria-label="Relative stop coordinates" viewBox="0 0 600 220">'
    def scale(axis):
        values = [p[axis] for p in points]
        return [(v-min(values))/(max(values)-min(values) or 1) for v in values]
    coords = [(20+x*550,190-y*165) for x,y in zip(scale(1),scale(0))]
    result = "vehicle,sequence,stop,load\n"
    for vehicle,(route,color) in enumerate(zip(routes, ["#593abc","#c35217"]),1):
        line = " ".join(f"{coords[i][0]},{coords[i][1]}" for i in route)
        chart += f'<polyline points="{line}" fill="none" stroke="{color}" stroke-width="3"/>'
        body += f'<p style="color:{color}">Vehicle {vehicle} · {" → ".join(map(str,route))} · {sum(points[i][2] for i in route)}/10 units</p>'
        for order,i in enumerate(route):
            result += f"{vehicle},{order},{i},{points[i][2]}\n"
    for i,(x,y) in enumerate(coords):
        chart += f'<circle cx="{x}" cy="{y}" r="5"/><text x="{x+6}" y="{y-4}">{i}</text>'
    for i in missing:
        result += f"unassigned,,{i},{points[i][2]}\n"
    return body + chart + '</svg><a href="/export">Download routes</a> <a href="/map">Online map (external tiles)</a>', result


def online(data):
    from fastapi.responses import HTMLResponse
    if not data:
        return HTMLResponse("Load stops first",404)
    pts = [(float(x),float(y)) for x,y,_ in list(csv.reader(StringIO(data.decode("utf-8-sig"))))[1:]]
    m = folium.Map(location=pts[0])
    m.fit_bounds(pts)
    for i,p in enumerate(pts):
        folium.Marker(p,tooltip=str(i)).add_to(m)
    lines = list(csv.DictReader(StringIO(analyze(data)[1])))
    for v,color in [("1","purple"),("2","orange")]:
        folium.PolyLine([pts[int(r["stop"])] for r in lines if r["vehicle"]==v],color=color).add_to(m)
    return HTMLResponse(m.get_root().render())


if __name__ == "__main__":
    app = dashboard("RouteWise", "Two vehicles · 10 units each. Depot first (load 0), then 1–40 stops (1–10 units). Straight-line estimates only. New uploads replace stops.", analyze, "#593abc")
    async def map_view():
        return online(app.state.latest())
    app.add_api_route("/map", map_view)
    run(app,5052)
