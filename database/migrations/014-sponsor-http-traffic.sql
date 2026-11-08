-- Separate from browser RUM: HTTP zone unique IPs and request-country aggregates.
CREATE TABLE sponsor_http_traffic (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object')
);
INSERT INTO sponsor_jobs(name) VALUES ('http-traffic');
