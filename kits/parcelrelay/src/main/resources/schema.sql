create table if not exists parcel(code text primary key);
create table if not exists scan(
 id bigint generated always as identity primary key,
 code text references parcel(code) not null,
 event text not null, state text not null,
 recorded timestamptz default now(), unique(code,event)
);
