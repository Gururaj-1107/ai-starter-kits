create table if not exists seats(
 seat varchar(3) primary key,
 ticket uuid not null,
 expires timestamptz not null,
 confirmed boolean not null default false
);
