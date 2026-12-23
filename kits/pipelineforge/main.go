package main

import (
	"database/sql"
	"encoding/json"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
)

type Input struct{ Graph string }
type Step struct {
	Name       string
	Start, End int
}
type Schedule struct {
	Input   Input
	Steps   []Step
	Minutes int
	Path    string
}

var namePattern = regexp.MustCompile("^[A-Za-z][A-Za-z0-9_-]{0,39}$")

// Each line is a step name, a positive duration and zero or more prerequisites.
func schedule(in Input) (Schedule, bool) {
	result := Schedule{Input: in}
	durations := map[string]int{}
	deps := map[string][]string{}
	var order []string
	for _, line := range strings.Split(in.Graph, "\n") {
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		if len(fields) < 2 || !namePattern.MatchString(fields[0]) || len(order) >= 100 {
			return result, false
		}
		name := fields[0]
		minutes, err := strconv.Atoi(fields[1])
		if err != nil || minutes < 1 || minutes > 1440 || durations[name] != 0 {
			return result, false
		}
		durations[name] = minutes
		deps[name] = fields[2:]
		order = append(order, name)
	}
	visiting := map[string]bool{}
	end := map[string]int{}
	paths := map[string]string{}
	var visit func(string) bool
	visit = func(name string) bool {
		if visiting[name] || durations[name] == 0 {
			return false
		}
		if end[name] > 0 {
			return true
		}
		visiting[name] = true
		start := 0
		prefix := ""
		for _, dep := range deps[name] {
			if !visit(dep) {
				return false
			}
			if end[dep] > start {
				start = end[dep]
				prefix = paths[dep] + " → "
			}
		}
		paths[name] = prefix + name
		end[name] = start + durations[name]
		result.Steps = append(result.Steps, Step{name, start, end[name]})
		if end[name] > result.Minutes {
			result.Minutes = end[name]
			result.Path = paths[name]
		}
		visiting[name] = false
		return true
	}
	for _, name := range order {
		if !visit(name) {
			return result, false
		}
	}
	return result, len(order) > 0
}
func main() {
	db, err := sql.Open("sqlite", "pipeline.db")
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
			http.Error(w, "Check names, durations, dependencies and cycles", 400)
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
		port = "8097"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
