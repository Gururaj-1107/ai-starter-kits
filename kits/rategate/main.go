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

type Burst struct {
	Client                        string
	Limit, Window, Advance, Count int64
}
type Usage struct {
	Client                                       string
	Limit, Window, Clock, Used, Accepted, Denied int64
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec("CREATE TABLE IF NOT EXISTS clients(client TEXT PRIMARY KEY,quota INTEGER,window_size INTEGER,tick INTEGER,used INTEGER,accepted INTEGER,denied INTEGER)")
	if err != nil {
		panic(err)
	}
	return db
}
func burst(db *sql.DB, b Burst) error {
	if !regexp.MustCompile("^[a-zA-Z0-9_-]{1,32}$").MatchString(b.Client) || b.Limit < 1 || b.Limit > 100000 || b.Window < 1 || b.Window > 86400 || b.Advance < 0 || b.Advance > 86400 || b.Count < 1 || b.Count > 100000 {
		return errors.New("invalid burst")
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec("INSERT OR IGNORE INTO clients VALUES(?,?,?,0,0,0,0)", b.Client, b.Limit, b.Window)
	if err != nil {
		return err
	}
	var tick, used int64
	err = tx.QueryRow("SELECT tick,used FROM clients WHERE client=? AND quota=? AND window_size=?", b.Client, b.Limit, b.Window).Scan(&tick, &used)
	if err != nil {
		return err
	}
	if tick/b.Window != (tick+b.Advance)/b.Window {
		used = 0
	}
	accepted := min(b.Count, b.Limit-used)
	_, err = tx.Exec("UPDATE clients SET tick=tick+?,used=?,accepted=accepted+?,denied=denied+? WHERE client=?", b.Advance, used+accepted, accepted, b.Count-accepted, b.Client)
	if err != nil {
		return err
	}
	return tx.Commit()
}
func main() {
	db := open("limits.db")
	defer db.Close()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var b Burst
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&b) != nil || burst(db, b) != nil {
				w.WriteHeader(400)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("SELECT * FROM clients ORDER BY client")
		if err != nil {
			w.WriteHeader(500)
			return
		}
		defer rows.Close()
		list := []Usage{}
		for rows.Next() {
			var u Usage
			if rows.Scan(&u.Client, &u.Limit, &u.Window, &u.Clock, &u.Used, &u.Accepted, &u.Denied) != nil {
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
		port = "8103"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
