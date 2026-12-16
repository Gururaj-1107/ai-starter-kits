package main

import (
 "crypto/sha256"
 "encoding/hex"
 "encoding/json"
 "fmt"
 "io"
 "io/fs"
 "os"
 "path/filepath"
 "reflect"
)

func inventory(root string) (map[string]string, error) {
 entries := map[string]string{}
 info, err := os.Stat(root)
 if err != nil || !info.IsDir() { return nil, fmt.Errorf("expected a directory: %s", root) }
 err = filepath.WalkDir(root, func(path string, entry fs.DirEntry, walkErr error) error {
  if walkErr != nil { return walkErr }
  if entry.IsDir() { return nil }
  if !entry.Type().IsRegular() { return fmt.Errorf("unsupported file: %s", path) }
  file, err := os.Open(path)
  if err != nil { return err }
  defer file.Close()
  hash := sha256.New()
  if _, err := io.Copy(hash,file); err != nil { return err }
  name,err := filepath.Rel(root,path)
  if err != nil { return err }
  entries[filepath.ToSlash(name)] = hex.EncodeToString(hash.Sum(nil))
  return nil
 })
 return entries,err
}

func run(args []string) error {
 if len(args)!=3 { return fmt.Errorf("usage: verifier create|verify DIRECTORY MANIFEST.json") }
 root,err:=filepath.Abs(args[1]); if err!=nil{return err}
 manifest,err:=filepath.Abs(args[2]); if err!=nil{return err}
 if filepath.IsLocal(relative(root,manifest)) {return fmt.Errorf("keep the manifest outside the release directory")}
 actual,err:=inventory(root); if err!=nil{return err}
 switch args[0] {
 case "create":
  data,err:=json.MarshalIndent(actual,"","  "); if err!=nil{return err}
  return os.WriteFile(manifest,data,0644)
 case "verify":
  data,err:=os.ReadFile(manifest); if err!=nil{return err}
  var expected map[string]string
  if err=json.Unmarshal(data,&expected);err!=nil{return err}
  if !reflect.DeepEqual(expected,actual){
   for key,value:=range expected {if actual[key]!=value {fmt.Fprintln(os.Stderr,"changed or missing:",key)}}
   for key:=range actual {if _,ok:=expected[key];!ok {fmt.Fprintln(os.Stderr,"unexpected:",key)}}
   return fmt.Errorf("release differs")
  }
  fmt.Println("All release files match.")
  return nil
 default: return fmt.Errorf("choose create or verify")
 }
}
func relative(root,path string)string {value,_:=filepath.Rel(root,path);return value}
func main(){if err:=run(os.Args[1:]);err!=nil{fmt.Fprintln(os.Stderr,err);os.Exit(1)}}
