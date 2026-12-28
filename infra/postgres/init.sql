-- PostgreSQL 16 initialization script for NocoDB Local ERP Platform
-- Enables required extensions and creates the _nc_meta metadata schema

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "btree_gin";

CREATE SCHEMA IF NOT EXISTS "_nc_meta";
