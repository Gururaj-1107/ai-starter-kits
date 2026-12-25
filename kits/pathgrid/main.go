package main

import (
	"database/sql"
	"encoding/json"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
)

type Input struct{ Grid []int }
type Route struct {
	Cost, Expanded int
	Path           []int
}
type Result struct {
	Grid            []int
	Dijkstra, AStar Route
}

func search(grid []int, heuristic bool) Route {
	dist, prev, seen := [16]int{}, [16]int{}, [16]bool{}
	for i := 1; i < 16; i++ {
		dist[i] = 1000
	}
	expanded := 0
	for {
		best, u := 1000, -1
		for i, d := range dist {
			if seen[i] || grid[i] == 0 {
				continue
			}
			if heuristic {
				d += 6 - i/4 - i%4
			}
			if d < best {
				best, u = d, i
			}
		}
		if u < 0 {
			return Route{-1, expanded, nil}
		}
		seen[u] = true
		expanded++
		if u == 15 {
			path := []int{}
			for i := u; ; i = prev[i] {
				path = append([]int{i}, path...)
				if i == 0 {
					break
				}
			}
			return Route{dist[u], expanded, path}
		}
		for _, v := range []int{u - 4, u + 4, u - 1, u + 1} {
			if v < 0 || v >= 16 || grid[v] == 0 || seen[v] || (v/4 != u/4 && v%4 != u%4) {
				continue
			}
			if dist[u]+grid[v] < dist[v] {
				dist[v] = dist[u] + grid[v]
				prev[v] = u
			}
		}
	}
}

func solve(in Input) (Result, bool) {
	g := in.Grid
	if len(g) != 16 || g[0] != 1 || g[15] != 1 {
		return Result{}, false
	}
	for _, v := range g {
		if v != 0 && v != 1 && v != 5 {
			return Result{}, false
		}
	}
	return Result{g, search(g, false), search(g, true)}, true
}
func main() {
	db, err := sql.Open("sqlite", "grids.db")
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, data TEXT)"); err != nil {
		log.Fatal(err)
	}
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("GET /api", func(w http.ResponseWriter, r *http.Request) {
		var data string
		err := db.QueryRow("SELECT data FROM runs WHERE id=1").Scan(&data)
		if err == sql.ErrNoRows {
			data = "{}"
		} else if err != nil {
			http.Error(w, "Storage error", 500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(data))
	})
	http.HandleFunc("POST /api", func(w http.ResponseWriter, r *http.Request) {
		var in Input
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&in) != nil {
			http.Error(w, "Invalid request", 400)
			return
		}
		result, ok := solve(in)
		if !ok {
			http.Error(w, "Use 16 cells of 0, 1 or 5 and fixed endpoints", 400)
			return
		}
		data, err := json.Marshal(result)
		if err != nil {
			http.Error(w, "Encoding error", 500)
			return
		}
		if _, err = db.Exec("INSERT OR REPLACE INTO runs VALUES (1,?)", string(data)); err != nil {
			http.Error(w, "Storage error", 500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write(data)
	})
	port := os.Getenv("PORT")
	if port == "" {
		port = "8099"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
