#!/usr/bin/env python3
"""Keyless endpoint probe + build-day QRL/Anthropic recapture for Warbeck.

Never invents numbers. On any failed read, stores the error and leaves the field null.
Does not print or read API keys. Public endpoints only.
The vault-reader reference remains fixtures/raw/round3/qrl_capture.py.
GeckoTerminal search must pass include=base_token,quote_token,dex.
"""
from __future__ import annotations

import base64
import datetime
import json
import os
import time
import traceback
import urllib.error
import urllib.parse
import urllib.request

import base58

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("WARBECK_OUT", HERE)
REPO_RAW = os.environ.get("WARBECK_RAW", HERE)
OLD_SLIM = os.path.join(REPO_RAW, "round3", "coinslist.slim.json")
RPC = "https://api.mainnet-beta.solana.com"
CG = "https://api.coingecko.com/api/v3"
GT = "https://api.geckoterminal.com/api/v2"
JUP = "https://lite-api.jup.ag/tokens/v2/search"
DEX = "https://api.dexscreener.com/latest/dex/search"
WSOL = "So11111111111111111111111111111111111111112"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
TOKEN_PROGS = {
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
}
UA = "WarbeckBuildReady/1.0 (keyless recapture)"
os.makedirs(OUT_DIR, exist_ok=True)

probe_log: list[dict] = []


def now_utc():
    return datetime.datetime.now(datetime.timezone.utc)


def now_wat_naive():
    # box clock is Africa/Lagos
    return datetime.datetime.now().isoformat()


def http_json(url, method="GET", body=None, headers=None, timeout=60, label=None, save_path=None):
    hdrs = {"User-Agent": UA, "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    data = body.encode() if isinstance(body, str) else body
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    t0 = time.time()
    rec = {
        "label": label or url,
        "url": url,
        "method": method,
        "ok": False,
        "status": None,
        "seconds": None,
        "bytes": 0,
        "rate_limit": {},
        "error": None,
        "content_type": None,
        "sample_keys": None,
        "note": None,
    }
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            rec["status"] = resp.status
            rec["content_type"] = resp.headers.get("Content-Type")
            rec["bytes"] = len(raw)
            rec["seconds"] = round(time.time() - t0, 3)
            interesting = [
                "retry-after",
                "x-ratelimit-limit",
                "x-ratelimit-remaining",
                "x-ratelimit-reset",
                "ratelimit-limit",
                "ratelimit-remaining",
                "ratelimit-reset",
                "x-request-id",
            ]
            for k, v in resp.headers.items():
                if k.lower() in interesting or "rate" in k.lower() or "retry" in k.lower():
                    rec["rate_limit"][k] = v
            if save_path:
                with open(save_path, "wb") as f:
                    f.write(raw)
            parsed = None
            try:
                parsed = json.loads(raw.decode("utf-8"))
            except Exception as e:
                rec["note"] = f"non-json: {e}"
            rec["ok"] = 200 <= resp.status < 300
            if isinstance(parsed, dict):
                rec["sample_keys"] = list(parsed.keys())[:30]
            elif isinstance(parsed, list):
                rec["sample_keys"] = [f"list[{len(parsed)}]"]
                if parsed and isinstance(parsed[0], dict):
                    rec["sample_keys"].append({"item0": list(parsed[0].keys())[:25]})
            probe_log.append(rec)
            return parsed, rec
    except urllib.error.HTTPError as e:
        raw = e.read() if e.fp else b""
        rec["status"] = e.code
        rec["bytes"] = len(raw)
        rec["seconds"] = round(time.time() - t0, 3)
        rec["error"] = raw[:500].decode("utf-8", "replace")
        for k, v in (e.headers or {}).items():
            if "rate" in k.lower() or "retry" in k.lower():
                rec["rate_limit"][k] = v
        probe_log.append(rec)
        return None, rec
    except Exception as e:
        rec["seconds"] = round(time.time() - t0, 3)
        rec["error"] = f"{type(e).__name__}: {e}"
        probe_log.append(rec)
        return None, rec


def http_json_retry(url, retries=4, sleep=2.0, **kw):
    last = None
    for i in range(retries):
        parsed, rec = http_json(url, **kw)
        last = (parsed, rec)
        if rec["status"] == 429:
            wait = rec["rate_limit"].get("Retry-After") or rec["rate_limit"].get("retry-after")
            try:
                wait = float(wait)
            except Exception:
                wait = sleep + i * 3
            print(f"  429 on {rec['label']}, sleeping {wait}s")
            time.sleep(wait)
            continue
        if rec["ok"]:
            return parsed, rec
        if rec["status"] and rec["status"] >= 500:
            time.sleep(sleep + i * 2)
            continue
        return parsed, rec
    return last


def rpc(method, params):
    err = None
    for i in range(5):
        payload = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params})
        parsed, rec = http_json(
            RPC,
            method="POST",
            body=payload,
            headers={"Content-Type": "application/json"},
            timeout=30,
            label=f"rpc:{method}",
        )
        # don't flood probe_log with every vault call after the first few
        if len([p for p in probe_log if p["label"].startswith("rpc:")]) > 8:
            if probe_log and probe_log[-1]["label"].startswith("rpc:"):
                probe_log.pop()
        if parsed and "result" in parsed:
            return parsed["result"]
        if parsed and "error" in parsed:
            err = parsed["error"]
        else:
            err = rec.get("error") or rec.get("status")
        time.sleep(2 + i * 2)
    return {"_err": str(err)}


def quote_side(pool, quote_mint):
    acc = rpc("getAccountInfo", [pool, {"encoding": "base64"}])
    if not acc or "_err" in acc or not acc.get("value"):
        return {"error": "pool account not found", "raw": acc if isinstance(acc, dict) and acc.get("_err") else None}
    v = acc["value"]
    data = base64.b64decode(v["data"][0])
    owner = v["owner"]
    lamports = v["lamports"]
    cands = list(
        dict.fromkeys(
            base58.b58encode(data[i : i + 32]).decode()
            for i in range(0, max(0, len(data) - 31))
        )
    )
    found = []
    for i in range(0, len(cands), 100):
        res = rpc("getMultipleAccounts", [cands[i : i + 100], {"encoding": "jsonParsed"}])
        if isinstance(res, dict) and "_err" in res:
            continue
        values = res.get("value") if isinstance(res, dict) else res
        if not isinstance(values, list):
            continue
        for k, a in zip(cands[i : i + 100], values):
            if not isinstance(a, dict):
                continue
            if a.get("owner") in TOKEN_PROGS and isinstance(a.get("data"), dict):
                info = a["data"]["parsed"].get("info", {})
                if info.get("mint") == quote_mint and "tokenAmount" in info:
                    found.append(
                        {
                            "vault": k,
                            "amount": float(info["tokenAmount"]["uiAmount"] or 0),
                            "authority": info.get("owner"),
                        }
                    )
        time.sleep(0.4)
    return {"program": owner, "pool_lamports": lamports, "data_len": len(data), "quote_vaults": found}


def parse_gt_pools(payload):
    if not payload or "data" not in payload:
        return []
    included = {}
    for inc in payload.get("included") or []:
        included[inc.get("id")] = inc
    out = []
    for item in payload.get("data") or []:
        attrs = item.get("attributes") or {}
        rel = item.get("relationships") or {}

        def rel_obj(name):
            data = (rel.get(name) or {}).get("data") or {}
            return included.get(data.get("id"), data)

        base = rel_obj("base_token")
        quote = rel_obj("quote_token")
        dex = rel_obj("dex")
        base_attrs = base.get("attributes") or {}
        quote_attrs = quote.get("attributes") or {}
        # ids look like "solana_<mint>"
        def mint_of(obj, attrs_):
            addr = attrs_.get("address")
            if addr:
                return addr
            oid = obj.get("id") or ""
            if "_" in oid:
                return oid.split("_", 1)[1]
            return oid

        dex_id = (dex.get("id") if isinstance(dex, dict) else None) or (
            (dex.get("attributes") or {}).get("identifier") if isinstance(dex, dict) else None
        )
        if not dex_id and isinstance(dex, dict):
            dex_id = (dex.get("attributes") or {}).get("name")
        vol = attrs.get("volume_usd") or {}
        if isinstance(vol, dict):
            vol24 = vol.get("h24")
        else:
            vol24 = vol
        chg = attrs.get("price_change_percentage") or {}
        chg24 = chg.get("h24") if isinstance(chg, dict) else chg
        tx = attrs.get("transactions") or {}
        tx24 = tx.get("h24") if isinstance(tx, dict) else tx
        rec = {
            "pool": attrs.get("address") or (item.get("id") or "").split("_", 1)[-1],
            "pool_name": attrs.get("name"),
            "dex": dex_id,
            "created": attrs.get("pool_created_at"),
            "base_mint": mint_of(base, base_attrs),
            "base_name": base_attrs.get("name"),
            "base_symbol": base_attrs.get("symbol"),
            "base_cg_id": base_attrs.get("coingecko_coin_id"),
            "quote_mint": mint_of(quote, quote_attrs),
            "quote_symbol": quote_attrs.get("symbol"),
            "displayed_liquidity_usd": _num(attrs.get("reserve_in_usd")),
            "vol24_usd": _num(vol24),
            "chg24_pct": chg24,
            "price_usd": attrs.get("base_token_price_usd"),
            "fdv_usd": attrs.get("fdv_usd"),
            "tx24": tx24,
        }
        out.append(rec)
    return out


def _num(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except Exception:
        return v


def gt_search(query, network="solana", pages=3, pause=1.2):
    seen = {}
    page_meta = []
    for page in range(1, pages + 1):
        url = f"{GT}/search/pools?query={urllib.parse.quote(query)}&network={network}&page={page}&include=base_token,quote_token,dex"
        parsed, rec = http_json_retry(url, label=f"gt:{query}:p{page}", timeout=45)
        n = len((parsed or {}).get("data") or []) if isinstance(parsed, dict) else 0
        page_meta.append({"page": page, "status": rec["status"], "rows": n, "seconds": rec["seconds"]})
        for p in parse_gt_pools(parsed or {}):
            if p["pool"] and p["pool"] not in seen:
                seen[p["pool"]] = p
        time.sleep(pause)
    return seen, page_meta


def jup_search(query):
    url = f"{JUP}?query={urllib.parse.quote(query)}"
    parsed, rec = http_json_retry(url, label=f"jup:{query[:40]}", timeout=30)
    return parsed or [], rec


def slim_coin(c):
    return {
        "id": c.get("id"),
        "symbol": c.get("symbol"),
        "name": c.get("name"),
        "platforms": c.get("platforms") or {},
    }


def main():
    print("== probe + recapture start", now_wat_naive(), "WAT ==")

    # ---- light probes ----
    http_json_retry(f"{CG}/ping", label="cg:ping", timeout=20)
    time.sleep(1.5)
    sol_price_data, sol_rec = http_json_retry(
        f"{CG}/simple/price?ids=solana&vs_currencies=usd", label="cg:simple/price:solana", timeout=20
    )
    time.sleep(1.5)
    http_json_retry(f"{CG}/search?query=qrl", label="cg:search:qrl", timeout=20)
    time.sleep(1.5)
    http_json_retry(f"{CG}/search?query=anthropic", label="cg:search:anthropic", timeout=20)
    time.sleep(1.5)
    http_json_retry(f"{CG}/rwas/list", label="cg:rwas/list", timeout=60)
    time.sleep(1.5)
    http_json_retry(
        f"{CG}/coins/markets?vs_currency=usd&ids=quantum-resistant-ledger",
        label="cg:markets:qrl",
        timeout=20,
    )
    time.sleep(1.5)
    qrl_coin, qrl_coin_rec = http_json_retry(
        f"{CG}/coins/quantum-resistant-ledger?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false",
        label="cg:coins/id:qrl",
        timeout=30,
    )
    time.sleep(1.5)
    # expected 401
    http_json(
        f"{CG}/onchain/search/pools?query=QRL&network=solana",
        label="cg:onchain/search/pools",
        timeout=20,
    )
    time.sleep(1.0)

    # Jupiter paths (keyless lite)
    jup_qrl, _ = jup_search("QRL")
    time.sleep(0.8)
    http_json_retry(
        "https://api.jup.ag/tokens/v2/search?query=QRL",
        label="jup-paid-host-no-key:QRL",
        timeout=20,
    )
    time.sleep(0.5)
    # DexScreener
    http_json_retry(f"{DEX}?q=QRL", label="dexscreener:search:QRL", timeout=20)
    time.sleep(0.5)
    # Solana RPC health
    rpc("getHealth", [])
    rpc("getSlot", [])

    # one GT page already covered in search below; still probe page shape
    http_json_retry(
        f"{GT}/search/pools?query=QRL&network=solana&page=1",
        label="gt:probe:QRL:p1",
        timeout=45,
    )
    time.sleep(1.0)

    # ---- coins list ----
    slim_path = os.path.join(OUT_DIR, "coinslist.slim.new.json")
    coins, coins_rec = http_json_retry(
        f"{CG}/coins/list?include_platform=true",
        label="cg:coins/list?include_platform=true",
        timeout=180,
        save_path=os.path.join(OUT_DIR, "coinslist.raw.json"),
    )
    coins = coins or []
    slim = [slim_coin(c) for c in coins if isinstance(c, dict)]
    with open(slim_path, "w") as f:
        json.dump(slim, f, separators=(",", ":"))
    n_sol = sum(1 for c in slim if (c.get("platforms") or {}).get("solana"))
    qrl_hits = [
        c
        for c in slim
        if c.get("id") == "quantum-resistant-ledger"
        or (c.get("symbol") or "").lower() == "qrl"
        or "quantum resistant ledger" in (c.get("name") or "").lower()
    ]
    print(f"coins list: {len(slim)} coins, {n_sol} with solana mint, qrl-ish {len(qrl_hits)}")
    for c in qrl_hits:
        print("  ", c["id"], c["symbol"], "platforms", list((c.get("platforms") or {}).keys()), "sol", (c.get("platforms") or {}).get("solana"))

    # compare to old slim
    compare = {"old_exists": os.path.exists(OLD_SLIM)}
    if compare["old_exists"]:
        with open(OLD_SLIM) as f:
            old = json.load(f)
        old_ids = {c["id"] for c in old}
        new_ids = {c["id"] for c in slim}
        compare.update(
            {
                "old_count": len(old),
                "new_count": len(slim),
                "old_sol": sum(1 for c in old if (c.get("platforms") or {}).get("solana")),
                "new_sol": n_sol,
                "added": sorted(new_ids - old_ids)[:40],
                "removed": sorted(old_ids - new_ids)[:40],
                "added_n": len(new_ids - old_ids),
                "removed_n": len(old_ids - new_ids),
            }
        )
        def plat_sol(lst, cid):
            for c in lst:
                if c.get("id") == cid:
                    return (c.get("platforms") or {}).get("solana"), list((c.get("platforms") or {}).keys())
            return None, []
        compare["qrl_old"] = plat_sol(old, "quantum-resistant-ledger")
        compare["qrl_new"] = plat_sol(slim, "quantum-resistant-ledger")
        anth_ids = [
            "anthropic-ondo-tokenized-stock",
            "anthropic-prestocks-2",
            "anthropic-xstock",
            "the-anthropic-order",
        ]
        compare["anthropic_sol_old"] = {i: plat_sol(old, i) for i in anth_ids}
        compare["anthropic_sol_new"] = {i: plat_sol(slim, i) for i in anth_ids}
        print("coinslist delta:", compare["old_count"], "->", compare["new_count"], "added", compare["added_n"], "removed", compare["removed_n"])

    with open(os.path.join(OUT_DIR, "coinslist-compare.json"), "w") as f:
        json.dump(compare, f, indent=2)

    # ---- QRL pools ----
    print("== GeckoTerminal QRL search ==")
    pool_map = {}
    gt_meta = {}
    for q, pages in [
        ("QRL", 3),
        ("Quantum Resistant Ledger", 3),
        ("Quantum Resistant", 3),
    ]:
        found, meta = gt_search(q, pages=pages)
        gt_meta[q] = meta
        for k, p in found.items():
            if k not in pool_map:
                pool_map[k] = p
        print(f"  query {q}: pages {meta}, unique so far {len(pool_map)}")

    def is_qrl_copy(p):
        sym = (p.get("base_symbol") or "").upper()
        name = (p.get("base_name") or "").lower()
        return sym == "QRL" or "quantum resistant ledger" in name

    strict = {k: p for k, p in pool_map.items() if is_qrl_copy(p)}
    print(f"  strict QRL-named pools: {len(strict)} / {len(pool_map)} searched")

    # real QRL from coin + markets
    md = (qrl_coin or {}).get("market_data") or {}
    platforms = (qrl_coin or {}).get("platforms") or {}
    coingecko_real_qrl = {
        "id": (qrl_coin or {}).get("id") or "quantum-resistant-ledger",
        "symbol": (qrl_coin or {}).get("symbol"),
        "name": (qrl_coin or {}).get("name"),
        "asset_platform_id": (qrl_coin or {}).get("asset_platform_id"),
        "platforms": platforms,
        "market_cap_rank": (qrl_coin or {}).get("market_cap_rank"),
        "price_usd": (md.get("current_price") or {}).get("usd"),
        "chg24_pct": (md.get("price_change_percentage_24h")),
        "vol24_usd": (md.get("total_volume") or {}).get("usd"),
        "source": qrl_coin_rec["url"] if qrl_coin_rec else None,
        "fetched_ok": bool(qrl_coin),
    }
    # fill from markets if coin endpoint failed
    # already have markets in probe_log; refetch cached? find last markets
    print("real QRL platforms:", platforms, "solana entry:", platforms.get("solana"), "rank", coingecko_real_qrl["market_cap_rank"], "price", coingecko_real_qrl["price_usd"])

    sp = None
    if isinstance(sol_price_data, dict):
        sp = (sol_price_data.get("solana") or {}).get("usd")
    if sp is None:
        print("WARN: sol price missing, quote_side_usd will be null for WSOL")

    print("== quote-side reserves for", len(strict), "pools ==")
    pools_out = []
    reserve_errors = 0
    for i, (k, p) in enumerate(sorted(strict.items(), key=lambda x: x[1].get("created") or "9999")):
        qm = p.get("quote_mint")
        rec = dict(p)
        try:
            qs = quote_side(k, qm) if qm else {"error": "no quote mint"}
        except Exception as e:
            qs = {"error": f"{type(e).__name__}: {e}"}
        rec["onchain"] = qs
        q_amt = None
        if qs.get("quote_vaults"):
            q_amt = max(x["amount"] for x in qs["quote_vaults"])
        elif p.get("dex") == "pump-fun" and "pool_lamports" in qs:
            q_amt = max(0, (qs["pool_lamports"] - 2_000_000) / 1e9)
            rec["onchain"]["note"] = (
                "bonding curve: SOL held as lamports in curve account (rent approx 0.002 SOL subtracted)"
            )
        elif qs.get("error"):
            reserve_errors += 1
        rec["quote_side_amount"] = q_amt
        if q_amt is not None and sp is not None and qm == WSOL:
            rec["quote_side_usd"] = q_amt * sp
        elif q_amt is not None and qm == USDC:
            rec["quote_side_usd"] = q_amt
        else:
            rec["quote_side_usd"] = None
        pools_out.append(rec)
        with open(os.path.join(OUT_DIR, "qrl-reserves-partial.json"), "w") as pf:
            json.dump({"n": len(pools_out), "pools": pools_out}, pf)
        print(
            f"  [{i+1}/{len(strict)}] {(p.get('created') or '')[:16]} {p.get('dex')} {(p.get('base_mint') or '')[:8]} "
            f"displayed={p.get('displayed_liquidity_usd')} quote_side={q_amt} err={qs.get('error')}"
        )

    # Jupiter + DexScreener crosscheck (do not show organicScore in product; store raw for fixture parity)
    unique_mints = []
    for p in pools_out:
        m = p.get("base_mint")
        if m and m not in unique_mints:
            unique_mints.append(m)
    jup_rows = []
    # search by symbol plus by mint batches
    for q in ["QRL", "Quantum Resistant Ledger"]:
        rows, rec = jup_search(q) if False else (jup_search(q)[0], None)
        # jup_search returns (parsed, rec)
    jup_by_mint = {}
    parsed, _ = jup_search("QRL")
    for row in parsed or []:
        if isinstance(row, dict) and row.get("id"):
            jup_by_mint[row["id"]] = row
    time.sleep(0.6)
    parsed2, _ = jup_search("Quantum Resistant Ledger")
    for row in parsed2 or []:
        if isinstance(row, dict) and row.get("id"):
            jup_by_mint[row["id"]] = row
    # mint batches of up to 100
    missing = [m for m in unique_mints if m not in jup_by_mint]
    for i in range(0, len(missing), 80):
        batch = missing[i : i + 80]
        parsed, rec = jup_search(",".join(batch))
        for row in parsed or []:
            if isinstance(row, dict) and row.get("id"):
                jup_by_mint[row["id"]] = row
        time.sleep(0.6)

    def jup_slim(row):
        if not row:
            return None
        return {
            "mint": row.get("id"),
            "symbol": row.get("symbol"),
            "name": row.get("name"),
            "isVerified": row.get("isVerified"),
            "tags": row.get("tags"),
            "organicScore": row.get("organicScore"),
            "audit": row.get("audit"),
        }

    jup_cross = [jup_slim(jup_by_mint[m]) for m in unique_mints if m in jup_by_mint]

    dex_parsed, dex_rec = http_json_retry(f"{DEX}?q=QRL", label="dexscreener:search:QRL:capture", timeout=20)
    dex_cross = []
    pairs = (dex_parsed or {}).get("pairs") if isinstance(dex_parsed, dict) else None
    if isinstance(pairs, list):
        for pr in pairs:
            if (pr.get("chainId") or "").lower() not in ("solana", "sol"):
                # still include if base symbol QRL
                if (pr.get("baseToken") or {}).get("symbol", "").upper() != "QRL":
                    continue
            base = pr.get("baseToken") or {}
            liq = pr.get("liquidity") or {}
            vol = pr.get("volume") or {}
            dex_cross.append(
                {
                    "pair": pr.get("pairAddress"),
                    "mint": base.get("address"),
                    "symbol": base.get("symbol"),
                    "liq_usd": (liq.get("usd") if isinstance(liq, dict) else liq),
                    "liq_quote": liq.get("quote") if isinstance(liq, dict) else None,
                    "vol24": vol.get("h24") if isinstance(vol, dict) else None,
                    "labels": pr.get("labels"),
                    "dexId": pr.get("dexId"),
                }
            )

    captured_at_utc = now_utc().isoformat()
    captured_at_wat = now_wat_naive()
    qrl_out = {
        "captured_at_utc": captured_at_utc,
        "captured_at_wat": captured_at_wat,
        "sol_usd_coingecko": sp,
        "method": (
            "GeckoTerminal keyless /api/v2/search/pools (QRL, Quantum Resistant Ledger, Quantum Resistant; "
            "network=solana; pages 1-3); kept pools whose base token symbol is QRL or name contains "
            "'Quantum Resistant Ledger'. Quote-side reserve read from Solana mainnet public RPC using the "
            "same method as fixtures/raw/round3/qrl_capture.py. CoinGecko keyless /coins/{id} and "
            "/simple/price. Jupiter keyless https://lite-api.jup.ag/tokens/v2/search. DexScreener keyless "
            "latest/dex/search as a cross-check only."
        ),
        "coingecko_real_qrl": coingecko_real_qrl,
        "search_meta": gt_meta,
        "pools_searched_unfiltered": len(pool_map),
        "pools": pools_out,
        "dexscreener_crosscheck": dex_cross,
        "jupiter_crosscheck": jup_cross,
        "summary": {
            "strict_pools": len(pools_out),
            "unique_base_mints": len(unique_mints),
            "reserve_read_errors": reserve_errors,
            "real_qrl_has_solana_platform": bool((platforms or {}).get("solana")),
            "real_qrl_platforms_keys": list((platforms or {}).keys()),
        },
    }
    qrl_path = os.path.join(OUT_DIR, "qrl-capture-2026-12-05.json")
    with open(qrl_path, "w") as f:
        json.dump(qrl_out, f, indent=1)
    print("wrote", qrl_path, "pools", len(pools_out), "mints", len(unique_mints))

    # ---- Anthropic ----
    print("== Anthropic capture ==")
    time.sleep(2)
    search_anth, _ = http_json_retry(f"{CG}/search?query=anthropic", label="cg:search:anthropic:capture", timeout=20)
    time.sleep(1.5)
    rwas, _ = http_json_retry(f"{CG}/rwas/list", label="cg:rwas/list:capture", timeout=60)
    # issuer coins from slim by name/id containing anthropic
    issuer_coins = [
        c
        for c in slim
        if "anthropic" in (c.get("id") or "").lower() or "anthropic" in (c.get("name") or "").lower()
    ]
    issuer_ids = [c["id"] for c in issuer_coins]
    markets = []
    if issuer_ids:
        time.sleep(1.5)
        ids = ",".join(issuer_ids)
        markets, _ = http_json_retry(
            f"{CG}/coins/markets?vs_currency=usd&ids={urllib.parse.quote(ids)}&per_page=250",
            label="cg:markets:anthropic-issuers",
            timeout=30,
        )
    market_by_id = {m["id"]: m for m in (markets or []) if isinstance(m, dict)}
    issuer_out = []
    for c in issuer_coins:
        m = market_by_id.get(c["id"]) or {}
        issuer_out.append(
            {
                "id": c["id"],
                "symbol": c.get("symbol"),
                "name": c.get("name"),
                "platforms": c.get("platforms") or {},
                "market": {
                    "market_cap_rank": m.get("market_cap_rank"),
                    "current_price": m.get("current_price"),
                    "price_change_percentage_24h": m.get("price_change_percentage_24h"),
                    "total_volume": m.get("total_volume"),
                }
                if m
                else None,
            }
        )

    rwa_entries = []
    if isinstance(rwas, list):
        for r in rwas:
            blob = json.dumps(r).lower() if not isinstance(r, str) else r.lower()
            if "anthropic" in blob:
                rwa_entries.append(r)
    elif isinstance(rwas, dict):
        # maybe wrapped
        for key, val in rwas.items():
            if isinstance(val, list):
                for r in val:
                    if "anthropic" in json.dumps(r).lower():
                        rwa_entries.append(r)

    solana_real = {}
    for c in issuer_coins:
        sol = (c.get("platforms") or {}).get("solana")
        if sol:
            solana_real[sol] = c["id"]

    anth_pools = {}
    anth_gt = {}
    for q, pages in [
        ("Anthropic", 3),
        ("ANTHROPIC", 3),
        ("ANTX", 3),
        ("ANTON", 3),
        ("Claude", 2),
    ]:
        found, meta = gt_search(q, pages=pages)
        anth_gt[q] = meta
        for k, p in found.items():
            if k not in anth_pools:
                anth_pools[k] = p
        print(f"  anth query {q}: {meta}, unique {len(anth_pools)}")

    def is_anth_pool(p):
        name = (p.get("base_name") or "").lower()
        sym = (p.get("base_symbol") or "").upper()
        return ("anthropic" in name) or sym in {"ANTX", "ANTON", "ANTHROPIC"}

    anth_kept = [p for p in anth_pools.values() if is_anth_pool(p)]
    anth_kept.sort(key=lambda x: x.get("created") or "9999")

    backpack_mint = "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe"
    # in coins list?
    in_cg = [c for c in slim if (c.get("platforms") or {}).get("solana") == backpack_mint or c.get("id") == backpack_mint]
    jup_bp, _ = jup_search(backpack_mint)
    time.sleep(0.5)
    # GT token? skip if no simple endpoint; try search
    backpack_jup = None
    for row in jup_bp or []:
        if isinstance(row, dict) and row.get("id") == backpack_mint:
            backpack_jup = jup_slim(row)
            break
    if not backpack_jup and jup_bp:
        backpack_jup = jup_slim(jup_bp[0]) if isinstance(jup_bp, list) and jup_bp else jup_bp

    anth_out = {
        "captured_at_utc": now_utc().isoformat(),
        "captured_at_wat": now_wat_naive(),
        "method": (
            "CoinGecko keyless /search?query=anthropic, /rwas/list, /coins/list?include_platform=true, "
            "/coins/markets; GeckoTerminal keyless /search/pools network=solana for Anthropic, ANTHROPIC, "
            "ANTX, ANTON, Claude (pages 1-3 except Claude 1-2), filtered to base name containing Anthropic "
            "or symbol ANTX/ANTON/ANTHROPIC. Jupiter keyless lite-api.jup.ag/tokens/v2/search for Backpack ANT."
        ),
        "coingecko_rwa_entries": rwa_entries,
        "coingecko_issuer_coins": issuer_out,
        "solana_real_issuer_mints": solana_real,
        "solana_pools": anth_kept,
        "search_meta": anth_gt,
        "backpack_check": {
            "mint": backpack_mint,
            "in_coingecko_coins_list": in_cg,
            "jupiter": backpack_jup,
        },
        "summary": {
            "issuer_coins": len(issuer_out),
            "solana_mapped_issuer_mints": len(solana_real),
            "pools_kept": len(anth_kept),
            "backpack_in_coingecko": bool(in_cg),
            "backpack_isVerified": (backpack_jup or {}).get("isVerified") if isinstance(backpack_jup, dict) else None,
            "backpack_tags": (backpack_jup or {}).get("tags") if isinstance(backpack_jup, dict) else None,
        },
    }
    anth_path = os.path.join(OUT_DIR, "anthropic-capture-2026-12-05.json")
    with open(anth_path, "w") as f:
        json.dump(anth_out, f, indent=1)
    print("wrote", anth_path, "issuers", len(issuer_out), "sol mints", len(solana_real), "pools", len(anth_kept))

    # write probe log (trim huge errors)
    probe_path = os.path.join(OUT_DIR, "endpoint-probe-2026-12-05.json")
    # collapse repeated rpc noise already handled
    slim_probe = []
    rpc_kept = 0
    for rec in probe_log:
        if rec["label"].startswith("rpc:"):
            if rpc_kept >= 6:
                continue
            rpc_kept += 1
        slim_probe.append(rec)
    with open(probe_path, "w") as f:
        json.dump(
            {
                "captured_at_wat": now_wat_naive(),
                "probes": slim_probe,
                "coinslist_compare": compare,
                "qrl_summary": qrl_out["summary"],
                "anthropic_summary": anth_out["summary"],
            },
            f,
            indent=2,
        )
    print("wrote", probe_path)
    print("== done ==")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        with open(os.path.join(OUT_DIR, "recapture-error.txt"), "w") as f:
            f.write(traceback.format_exc())
        raise
