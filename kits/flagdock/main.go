package main

import (
	"database/sql"
	"encoding/json"
	"hash/fnv"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"regexp"
)

type Flag struct {
	Name, Env string
	Percent   int
}

var key = regexp.MustCompile("^[a-z][a-z0-9_-]{0,39}$")

func enabled(f Flag, user string) bool {
	h := fnv.New32a()
	h.Write([]byte(f.Env + ":" + f.Name + ":" + user))
	return int(h.Sum32()%100) < f.Percent
}

func server(db *sql.DB) http.Handler {
	db.SetMaxOpenConns(1)
	_, err := db.Exec("CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, name TEXT, env TEXT, percent INTEGER, changed TEXT DEFAULT CURRENT_TIMESTAMP)")
	if err != nil {
		panic(err)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	mux.HandleFunc("POST /flags", func(w http.ResponseWriter, r *http.Request) {
		var in struct {
			Name, Env string
			Percent   *int
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&in) != nil || !key.MatchString(in.Name) || (in.Env != "test" && in.Env != "production") || in.Percent == nil || *in.Percent < 0 || *in.Percent > 100 {
			http.Error(w, "Invalid rollout", 400)
			return
		}
		if _, err := db.Exec("INSERT INTO events(name,env,percent) VALUES(?,?,?)", in.Name, in.Env, *in.Percent); err != nil {
			http.Error(w, "Save failed", 500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(true)
	})
	mux.HandleFunc("GET /flags", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		rows, err := db.Query("SELECT name,env,percent,changed FROM events WHERE name=? AND env=? ORDER BY id DESC LIMIT 25", q.Get("name"), q.Get("env"))
		if err != nil {
			http.Error(w, "Read failed", 500)
			return
		}
		defer rows.Close()
		var history []string
		current := false
		for rows.Next() {
			var f Flag
			var when string
			if rows.Scan(&f.Name, &f.Env, &f.Percent, &when) != nil {
				http.Error(w, "Read failed", 500)
				return
			}
			if len(history) == 0 {
				current = enabled(f, q.Get("user"))
			}
			history = append(history, when+" UTC · "+format(f.Percent))
		}
		if rows.Err() != nil {
			http.Error(w, "Read failed", 500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]any{"enabled": current, "history": history})
	})
	return mux
}

func format(n int) string { b, _ := json.Marshal(n); return string(b) + "%" }

func main() {
	db, err := sql.Open("sqlite", "flags.db")
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	port := os.Getenv("PORT")
	if port == "" {
		port = "8094"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, server(db)))
}
