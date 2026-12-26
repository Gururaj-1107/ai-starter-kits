package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"strings"
	"time"
)

type Meeting struct {
	ID                           int
	Room, Title, Day, Start, End string
}

func reserve(db *sql.DB, m Meeting) error {
	_, dateErr := time.Parse("2006-01-02", m.Day)
	start, e1 := time.Parse("15:04", m.Start)
	end, e2 := time.Parse("15:04", m.End)
	if dateErr != nil || e1 != nil || e2 != nil || len(m.Start) != 5 || len(m.End) != 5 || !start.Before(end) ||
		(m.Room != "Atlas" && m.Room != "Cedar") || len(m.Title) > 100 || strings.TrimSpace(m.Title) == "" {
		return errors.New("invalid meeting")
	}
	// The conflict predicate and insertion share one SQLite write statement.
	result, err := db.Exec(`INSERT INTO meetings(room,title,day,start,finish)
 SELECT ?,?,?,?,? WHERE NOT EXISTS (
 SELECT 1 FROM meetings WHERE room=? AND day=? AND start<? AND finish>?)`,
		m.Room, m.Title, m.Day, m.Start, m.End, m.Room, m.Day, m.End, m.Start)
	if err != nil {
		return err
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return errors.New("room busy")
	}
	return nil
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("CREATE TABLE IF NOT EXISTS meetings(id INTEGER PRIMARY KEY AUTOINCREMENT,room TEXT,title TEXT,day TEXT,start TEXT,finish TEXT)"); err != nil {
		panic(err)
	}
	return db
}

func main() {
	db := open("rooms.db")
	defer db.Close()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var m Meeting
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&m) != nil {
				http.Error(w, "Invalid request", 400)
				return
			}
			if m.ID > 0 {
				result, err := db.Exec("DELETE FROM meetings WHERE id=?", m.ID)
				if err != nil {
					http.Error(w, "Unable to cancel", 500)
					return
				}
				if n, _ := result.RowsAffected(); n == 0 {
					http.Error(w, "Missing meeting", 404)
					return
				}
			} else if err := reserve(db, m); err != nil {
				http.Error(w, "Invalid time or room occupied", 409)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("SELECT * FROM meetings ORDER BY day,start,room")
		if err != nil {
			w.WriteHeader(500)
			return
		}
		defer rows.Close()
		list := []Meeting{}
		for rows.Next() {
			var m Meeting
			if rows.Scan(&m.ID, &m.Room, &m.Title, &m.Day, &m.Start, &m.End) != nil {
				w.WriteHeader(500)
				return
			}
			list = append(list, m)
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
		port = "8100"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
