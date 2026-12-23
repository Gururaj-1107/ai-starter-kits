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
	"time"
)

type Ballot struct {
	Code    string
	Ranking []string
}
type Result struct {
	Rounds  []map[string]int
	Outcome string
	Total   int
}

var code = regexp.MustCompile("^[a-z0-9-]{1,40}$")

func options() map[string]int { return map[string]int{"Chess": 0, "Music": 0, "Soccer": 0} }

func tally(votes [][]string) Result {
	active := options()
	result := Result{Total: len(votes), Outcome: "No ballots yet"}
	for len(votes) > 0 {
		counts := map[string]int{}
		for k := range active {
			counts[k] = 0
		}
		for _, vote := range votes {
			for _, name := range vote {
				if _, ok := active[name]; ok {
					counts[name]++
					break
				}
			}
		}
		result.Rounds = append(result.Rounds, counts)
		low := len(votes) + 1
		loser := ""
		for name, n := range counts {
			if n > len(votes)/2 {
				result.Outcome = name + " wins"
				return result
			}
			if n < low {
				low = n
				loser = name
			} else if n == low {
				loser = ""
			}
		}
		if loser == "" {
			result.Outcome = "Tied elimination"
			break
		}
		delete(active, loser)
	}
	return result
}

func api(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "POST" {
			var b Ballot
			if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048)).Decode(&b) != nil || len(b.Ranking) != 3 {
				http.Error(w, "Invalid ballot", 400)
				return
			}
			b.Code = strings.ToLower(strings.TrimSpace(b.Code))
			left := options()
			for _, name := range b.Ranking {
				delete(left, name)
			}
			if len(left) > 0 || !code.MatchString(b.Code) {
				http.Error(w, "Check code and ranking", 400)
				return
			}
			res, err := db.Exec("insert or ignore into votes values(?,?)", b.Code, strings.Join(b.Ranking, ","))
			if err != nil {
				http.Error(w, "Storage error", 500)
				return
			}
			if n, _ := res.RowsAffected(); n == 0 {
				http.Error(w, "Code already used", 409)
				return
			}
		} else if r.Method != "GET" {
			w.WriteHeader(405)
			return
		}
		rows, err := db.Query("select ranking from votes")
		if err != nil {
			http.Error(w, "Read error", 500)
			return
		}
		defer rows.Close()
		var votes [][]string
		for rows.Next() {
			var ranking string
			if rows.Scan(&ranking) != nil {
				w.WriteHeader(500)
				return
			}
			votes = append(votes, strings.Split(ranking, ","))
		}
		if rows.Err() != nil {
			w.WriteHeader(500)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(tally(votes))
	}
}

func main() {
	db, err := sql.Open("sqlite", "votes.db")
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err = db.Exec("create table if not exists votes(code text primary key,ranking text not null)"); err != nil {
		log.Fatal(err)
	}
	http.HandleFunc("/api", api(db))
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "index.html") })
	port := os.Getenv("PORT")
	if port == "" {
		port = "8095"
	}
	server := http.Server{Addr: "127.0.0.1:" + port, ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(server.ListenAndServe())
}
