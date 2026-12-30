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

type Release struct {
	ID                                    int
	Environment, Version, Action, Created string
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec("CREATE TABLE IF NOT EXISTS releases(id INTEGER PRIMARY KEY, environment TEXT, version TEXT, action TEXT, created TEXT)")
	if err != nil {
		panic(err)
	}
	return db
}
func rollback(db *sql.DB, b Release) error {
	invalid := errors.New("invalid release")
	token := regexp.MustCompile("^[a-zA-Z0-9_.-]{1,48}$")
	if !token.MatchString(b.Environment) || !token.MatchString(b.Version) {
		return invalid
	}
	switch b.Action {
	case "rollback":
		result, err := db.Exec(`INSERT INTO releases(environment,version,action,created)
 SELECT ?,?,'rollback',datetime('now') WHERE EXISTS
 (SELECT 1 FROM releases WHERE environment=? AND version=? AND action='released')
 AND ? <> (SELECT version FROM releases WHERE environment=? AND action!='failed' ORDER BY id DESC LIMIT 1)`,
			b.Environment, b.Version, b.Environment, b.Version, b.Version, b.Environment)
		if err != nil {
			return err
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			return invalid
		}
		return nil
	case "released", "failed":
		_, err := db.Exec("INSERT INTO releases(environment,version,action,created) VALUES(?,?,?,datetime('now'))", b.Environment, b.Version, b.Action)
		return err
	default:
		return invalid
	}
}
func main() {
	db := open("releases.db")
	defer db.Close()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var b Release
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&b) != nil || rollback(db, b) != nil {
				w.WriteHeader(400)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("SELECT * FROM releases ORDER BY id DESC")
		if err != nil {
			w.WriteHeader(500)
			return
		}
		defer rows.Close()
		list := []Release{}
		for rows.Next() {
			var u Release
			if rows.Scan(&u.ID, &u.Environment, &u.Version, &u.Action, &u.Created) != nil {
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
		port = "8119"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
