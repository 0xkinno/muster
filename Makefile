# Muster. Everything here runs on a local fork of QIE Mainnet: no keys, no money, no mainnet writes.
SHELL := /bin/bash
export MUSTER_CHAIN ?= fork

.PHONY: install build test fork deploy-local proof-local gates slither mutation

install:
	npm ci
	cd contracts && npm ci
	git submodule update --init --recursive

build:
	cd contracts && forge build

test:
	cd contracts && forge test

fork:
	./scripts/fork.sh

deploy-local: build
	MUSTER_CHAIN=fork node scripts/deploy.mjs

# The 10-minute judge path: reproduces S1 to S15 on a fresh fork.
proof-local: build fork
	@test -f .env.local || node scripts/make-wallets.mjs >/dev/null
	MUSTER_CHAIN=fork node scripts/deploy.mjs
	MUSTER_CHAIN=fork node scripts/proof.mjs

# Static analysis and mutation testing of MusterPayroll. See docs/ASSURANCE.md.
slither:
	cd contracts && slither src/MusterPayroll.sol --filter-paths "node_modules|lib|test"

mutation:
	node scripts/mutation.mjs --max 140 --workers 4
