package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"regexp"
)

type Incident struct {
	ID                                        int
	Service, Severity, Action, State, History string
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec("CREATE TABLE IF NOT EXISTS incidents(id INTEGER PRIMARY KEY, service TEXT, severity TEXT, state TEXT, history TEXT)")
	if err != nil {
		panic(err)
	}
	return db
}
func escalate(db *sql.DB, b Incident) error {
	invalid := errors.New("invalid incident")
	if b.Action == "open" {
		if !regexp.MustCompile("^[A-Za-z0-9_-]{1,45}$").MatchString(b.Service) || !regexp.MustCompile("^P[1-3]$").MatchString(b.Severity) {
			return invalid
		}
		_, err := db.Exec("INSERT INTO incidents(service,severity,state,history) VALUES(?,?,'Open',datetime('now')||' opened')", b.Service, b.Severity)
		return err
	}
	state := map[string]string{"escalate": "Escalated", "resolve": "Resolved"}[b.Action]
	if state == "" {
		return invalid
	}
	r, err := db.Exec("UPDATE incidents SET state=?,history=history||' / '||datetime('now')||' '||? WHERE id=? AND state!='Resolved' AND state!=?", state, state, b.ID, state)
	if err != nil {
		return err
	}
	if n, err := r.RowsAffected(); err != nil || n != 1 {
		return invalid
	}
	return nil
}
func main() {
	db := open("incidents.db")
	defer db.Close()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var b Incident
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&b) != nil || escalate(db, b) != nil {
				w.WriteHeader(400)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("SELECT * FROM incidents ORDER BY id DESC")
		if err != nil {
			w.WriteHeader(500)
			return
		}
		defer rows.Close()
		list := []Incident{}
		for rows.Next() {
			var u Incident
			if rows.Scan(&u.ID, &u.Service, &u.Severity, &u.State, &u.History) != nil {
				w.WriteHeader(500)
				return
			}
			list = append(list, u)
		}
		if rows.Err() != nil {
			w.WriteHeader(500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(list)
	})
	port := os.Getenv("PORT")
	if port == "" {
		port = "8115"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
