package main

import (
	"database/sql"
	"encoding/json"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"regexp"
	"strings"
)

type Input struct {
	Trace         string
	Capacity, TTL int
}
type Result struct {
	Hits, Misses int
	Steps        []string
}
type Simulation struct {
	Input     Input
	LRU, FIFO Result
}

func replay(in Input, lru bool) Result {
	var result Result
	var keys []string
	expiry := map[string]int{}
	for tick, key := range strings.Fields(in.Trace) {
		active := keys[:0]
		for _, k := range keys {
			if expiry[k] > tick {
				active = append(active, k)
			} else {
				delete(expiry, k)
			}
		}
		keys = active
		if _, hit := expiry[key]; hit {
			result.Hits++
			result.Steps = append(result.Steps, key+" hit")
			if lru {
				for i, k := range keys {
					if k == key {
						keys = append(keys[:i], keys[i+1:]...)
						break
					}
				}
				keys = append(keys, key)
			}
			continue
		}
		result.Misses++
		result.Steps = append(result.Steps, key+" miss")
		if len(keys) == in.Capacity {
			delete(expiry, keys[0])
			keys = keys[1:]
		}
		keys = append(keys, key)
		expiry[key] = tick + in.TTL
	}
	return result
}

var valid = regexp.MustCompile("^[A-Za-z0-9 _-]+$")

func simulate(in Input) (Simulation, bool) {
	if in.Capacity < 1 || in.Capacity > 128 || in.TTL < 1 || in.TTL > 10000 || !valid.MatchString(in.Trace) || len(strings.Fields(in.Trace)) == 0 || len(in.Trace) > 2000 {
		return Simulation{}, false
	}
	return Simulation{in, replay(in, true), replay(in, false)}, true
}

func main() {
	db, err := sql.Open("sqlite", "cache.db")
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
		result, ok := simulate(in)
		if !ok {
			http.Error(w, "Check trace, capacity and TTL", 400)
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
		port = "8096"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
