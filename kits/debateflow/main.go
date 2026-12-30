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

type Entry struct {
	Action, Team, Winner string
	ID                   int
}
type Match struct {
	ID, Round    int
	A, B, Winner string
}
type Table struct {
	Wins    map[string]int
	Matches []Match
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec("CREATE TABLE IF NOT EXISTS teams(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY, round INTEGER,a TEXT,b TEXT,winner TEXT DEFAULT '')")
	if err != nil {
		panic(err)
	}
	return db
}
func pair(db *sql.DB, e Entry) (Table, error) {
	var t = Table{Wins: map[string]int{}, Matches: []Match{}}
	bad := errors.New("check registration or result")
	tx, err := db.Begin()
	if err != nil {
		return t, err
	}
	defer tx.Rollback()
	var count int
	if err = tx.QueryRow("SELECT count(*) FROM matches").Scan(&count); err != nil {
		return t, err
	}
	rows, err := tx.Query("SELECT name FROM teams ORDER BY name")
	if err != nil {
		return t, err
	}
	teams := []string{}
	for rows.Next() {
		var s string
		if err = rows.Scan(&s); err != nil {
			return t, err
		}
		teams = append(teams, s)
		t.Wins[s] = 0
	}
	if err = rows.Err(); err != nil {
		return t, err
	}
	n := len(teams)
	switch e.Action {
	case "register":
		if count != 0 || n >= 32 || !regexp.MustCompile("^[A-Za-z0-9_-]{1,30}$").MatchString(e.Team) {
			return t, bad
		}
		if _, err = tx.Exec("INSERT INTO teams VALUES(?)", e.Team); err != nil {
			return t, err
		}
		t.Wins[e.Team] = 0
	case "schedule":
		if count != 0 || n < 2 || n%2 != 0 {
			return t, bad
		}
		for round := 1; round < n; round++ {
			for j := 0; j < n/2; j++ {
				if _, err = tx.Exec("INSERT INTO matches(round,a,b) VALUES(?,?,?)", round, teams[j], teams[n-1-j]); err != nil {
					return t, err
				}
			}
			last := teams[n-1]
			copy(teams[2:], teams[1:n-1])
			teams[1] = last
		}
	case "judge":
		res, err := tx.Exec("UPDATE matches SET winner=? WHERE id=? AND winner='' AND ? IN(a,b)", e.Winner, e.ID, e.Winner)
		if err != nil {
			return t, err
		}
		if num, err := res.RowsAffected(); err != nil || num != 1 {
			return t, bad
		}
	case "":
	default:
		return t, bad
	}
	m, err := tx.Query("SELECT * FROM matches ORDER BY id")
	if err != nil {
		return t, err
	}
	for m.Next() {
		var u Match
		if err = m.Scan(&u.ID, &u.Round, &u.A, &u.B, &u.Winner); err != nil {
			return t, err
		}
		if u.Winner != "" {
			t.Wins[u.Winner]++
		}
		t.Matches = append(t.Matches, u)
	}
	if err = m.Err(); err != nil {
		return t, err
	}
	return t, tx.Commit()
}
func main() {
	db := open("debates.db")
	defer db.Close()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		var e Entry
		if r.Method == "POST" {
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&e) != nil || e.Action == "" {
				w.WriteHeader(400)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		t, err := pair(db, e)
		if err != nil {
			w.WriteHeader(409)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(t)
	})
	port := os.Getenv("PORT")
	if port == "" {
		port = "8123"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
