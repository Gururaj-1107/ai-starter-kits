package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	_ "modernc.org/sqlite"
	"net/http"
	"os"
	"strings"
	"time"
)

type Job struct {
	ID, Attempts, Limit, Failures, Delay int
	Text, State                          string
	Due                                  int64
}

func open(path string) *sql.DB {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec("CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY, input TEXT, attempts INTEGER, maxtries INTEGER, fails INTEGER,due INTEGER,state TEXT)")
	if err != nil {
		panic(err)
	}
	return db
}
func retry(db *sql.DB, now int64) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var j Job
	err = tx.QueryRow("SELECT id,input,attempts,maxtries,fails FROM jobs WHERE state='Waiting' AND due<=? ORDER BY due,id LIMIT 1", now).Scan(&j.ID, &j.Text, &j.Attempts, &j.Limit, &j.Failures)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	j.Attempts++
	state := fmt.Sprintf("Done · %d words", len(strings.Fields(j.Text)))
	if j.Attempts <= j.Failures {
		state = "Waiting"
		if j.Attempts >= j.Limit {
			state = "Failed"
		}
	}
	if _, err = tx.Exec("UPDATE jobs SET state=?,attempts=?,due=? WHERE id=?", state, j.Attempts, now+3, j.ID); err != nil {
		return err
	}
	return tx.Commit()
}
func enqueue(db *sql.DB, j Job, now int64) error {
	if j.ID > 0 {
		result, err := db.Exec("UPDATE jobs SET state='Waiting',attempts=0,fails=0,due=? WHERE id=? AND state='Failed'", now, j.ID)
		if err != nil {
			return err
		}
		if n, _ := result.RowsAffected(); n != 1 {
			return errors.New("not failed")
		}
		return nil
	}
	if strings.TrimSpace(j.Text) == "" || len(j.Text) > 1000 || j.Limit < 1 || j.Limit > 5 || j.Failures < 0 || j.Failures > 5 || j.Delay < 0 || j.Delay > 3600 {
		return errors.New("invalid job")
	}
	_, err := db.Exec("INSERT INTO jobs(input,attempts,maxtries,fails,due,state) VALUES(?,0,?,?,?,'Waiting')", j.Text, j.Limit, j.Failures, now+int64(j.Delay))
	return err
}
func main() {
	db := open("jobs.db")
	defer db.Close()
	go func() {
		for tick := range time.Tick(time.Second) {
			if err := retry(db, tick.Unix()); err != nil {
				log.Print(err)
			}
		}
	}()
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	http.HandleFunc("/api", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var j Job
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&j) != nil || enqueue(db, j, time.Now().Unix()) != nil {
				w.WriteHeader(400)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("SELECT id,input,attempts,maxtries,due,state FROM jobs ORDER BY id DESC LIMIT 100")
		if err != nil {
			w.WriteHeader(500)
			return
		}
		defer rows.Close()
		list := []Job{}
		for rows.Next() {
			var j Job
			if rows.Scan(&j.ID, &j.Text, &j.Attempts, &j.Limit, &j.Due, &j.State) != nil {
				w.WriteHeader(500)
				return
			}
			list = append(list, j)
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(list)
	})
	port := os.Getenv("PORT")
	if port == "" {
		port = "8101"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, nil))
}
