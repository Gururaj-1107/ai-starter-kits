package main

import (
	"database/sql"
	"encoding/json"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

type Input struct {
	Jobs, Algorithm string
	Quantum         int
}
type Slice struct {
	Name       string
	Start, End int
}
type Result struct {
	Input
	Timeline []Slice
	Wait     float64
}
type Job struct {
	name string
	left int
}

func schedule(in Input) (Result, bool) {
	r := Result{Input: in}
	if in.Quantum < 1 || in.Quantum > 100 {
		return r, false
	}
	queue := []Job{}
	seen := map[string]bool{}
	total := 0
	for _, line := range strings.Split(strings.TrimSpace(in.Jobs), "\n") {
		f := strings.Fields(line)
		if len(f) != 2 || seen[f[0]] || !regexp.MustCompile("^[A-Za-z0-9_-]{1,20}$").MatchString(f[0]) {
			return r, false
		}
		duration, err := strconv.Atoi(f[1])
		if err != nil || duration < 1 || duration > 100 {
			return r, false
		}
		total += duration
		if total > 500 {
			return r, false
		}
		seen[f[0]] = true
		queue = append(queue, Job{f[0], duration})
	}
	switch in.Algorithm {
	case "SJF":
		sort.SliceStable(queue, func(i, j int) bool { return queue[i].left < queue[j].left })
	case "FCFS", "RR":
	default:
		return r, false
	}
	tick, wait := 0, -total
	for len(queue) > 0 {
		j := queue[0]
		queue = queue[1:]
		d := j.left
		if in.Algorithm == "RR" {
			d = min(d, in.Quantum)
		}
		r.Timeline = append(r.Timeline, Slice{j.name, tick, tick + d})
		tick += d
		j.left -= d
		if j.left > 0 {
			queue = append(queue, j)
		} else {
			wait += tick
		}
	}
	r.Wait = float64(wait) / float64(len(seen))
	return r, true
}
func main() {
	db, err := sql.Open("sqlite", "process.db")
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
		result, ok := schedule(in)
		if !ok {
			http.Error(w, "Use unique names and bursts of 1 to 100, at most 500 ticks total", 400)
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
		port = "8098"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
