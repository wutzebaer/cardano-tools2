# Drop

A contract for an NFT drop that mints a token only when it is bought. Not audited. The site uses it on its `/drop` pages.

## How it works

- **Create:** one transaction spends the seed output and puts the groups at the script address. Each group holds a marker token and a datum with the Merkle root of all tokens, the price, the seller and one bit per token.
- **Buy:** the buyer spends the group of the token and mints it in the same transaction. The contract checks that the token and its metadata belong to the drop, that it is not sold yet, that the price goes to the seller and that the group goes back with the token ticked off. The metadata stays at the script address (CIP-68).
- **Close:** the owner burns the marker of a group and takes its deposit back. A closed group cannot come back, so nothing more can be minted from it.
- **Burn (optional):** a drop is created either with or without the right to burn (`burnable`, the second parameter of the script, fixed for good). With it, whoever holds a token can burn it together with its metadata token and gets the deposit of the metadata back. The token stays ticked off, so it can never be bought again. Without it, only the owner can burn, and only while closing.

Token `n` belongs to group `n % groups`. Purchases in different groups do not get in each other's way.

Every group repeats the settings of the drop in its datum, including the two parameters of the script and where the list is published. So a page can show and use a drop knowing nothing but its policy id. All groups are created by one transaction, which holds at most 32 of them.

## What the contract does not check

- That every token of the list has its own name. Two entries with one name would mint the same token twice. Whoever creates the drop has to check the list, and buyers can read it.
- What the metadata says. It only checks that it is the metadata from the list.

## Building the list

The leaf of a token is `blake2b_256(00 ‖ hash of the metadata datum ‖ name)`. The contract hashes the metadata datum the way the chain writes Plutus data: lists open-ended, maps with a length, map entries in the order of the datum. A library that writes the datum differently (sorted keys, open-ended maps) produces another hash and every purchase is refused. `app/cardano/dropScript.ts` has an encoder that matches (`plutusCbor`).

## The site's code

The site builds its transactions in `app/cardano/dropTx.ts` with its own library. `offchain/site.mjs` runs exactly that code against the preview testnet with a throwaway key: it creates a drop, buys, burns and closes, and with `--dry` prints what the scripts used. It reads the key from `/keys/preview-key.json` and talks to the public Koios API. `offchain/measure.mjs` needs no chain: it builds the transactions from made-up outputs, runs the contract on them and fails if a budget in `dropTx.ts` is too small. Run it after every change to the contract or to the budgets:

```sh
cd offchain && npm ci && node --import ./site-hooks.mjs measure.mjs
```
`offchain/blueprint.mjs` writes the compiled contract into `app/cardano/dropBlueprint.ts`, run it after every `aiken build`.

Two helpers for looking at the pages on the preview testnet:

- `offchain/preview-api.mjs` stands in for the chain data API and the IPFS node, answering what the drop pages ask from the public Koios API of preview.
- `offchain/send.mjs` sends test ADA from the throwaway key to an address.

## Build and test

Aiken v1.1.24, run in a container:

```sh
aiken check   # tests
aiken build   # writes plutus.json
```
