package main

import (
 "encoding/json"
 "io"
 "log"
 "net/http"
 "os"
 "sync"
 "time"
)

type Event struct {
 At time.Time
 Payload json.RawMessage
}
func receiver() http.Handler {
 var mu sync.Mutex
 events := []Event{}
 mux := http.NewServeMux()
 mux.HandleFunc("GET /{$}",func(w http.ResponseWriter,r *http.Request){
  http.ServeFile(w,r,"index.html")
 })
 mux.HandleFunc("GET /events",func(w http.ResponseWriter,r *http.Request){
  mu.Lock()
  defer mu.Unlock()
  w.Header().Set("Content-Type","application/json")
  json.NewEncoder(w).Encode(events)
 })
 mux.HandleFunc("POST /receive",func(w http.ResponseWriter,r *http.Request){
  if r.Header.Get("Content-Type")!="application/json" {w.WriteHeader(415);return}
  body,err:=io.ReadAll(http.MaxBytesReader(w,r.Body,16384))
  if err!=nil || !json.Valid(body){w.WriteHeader(400);return}
  mu.Lock()
  defer mu.Unlock()
  events=append([]Event{{time.Now().UTC(),body}},events...)
  if len(events)>50 {events=events[:50]}
  w.WriteHeader(201)
 })
 return mux
}

func main(){
 port:=os.Getenv("PORT")
 if port==""{port="8091"}
 server:=http.Server{Addr:"127.0.0.1:"+port,Handler:receiver(),ReadTimeout:5*time.Second,WriteTimeout:10*time.Second}
 log.Fatal(server.ListenAndServe())
}
