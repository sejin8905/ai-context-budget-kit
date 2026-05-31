# Quickstart

## Install

```bash
npm install
```

## Run Tests

```bash
npm test
```

## Run The Basic Demo

```bash
npm run dev
```

## Run The Packing Demo

```bash
npm run demo:pack
```

## Run The Failure Demo

```bash
npm run demo:fail
```

## Run The CLI

```bash
npm run cli:pass
npm run cli:fail
```

The failing fixture should exit with code `1`. That is intentional.

## Important

This starter uses approximate token estimates. It is meant to help you catch obviously oversized prompt assemblies before provider calls, not to replace provider-native token counting.
