import json,urllib.request,time,base64,base58,datetime
RPC="https://api.mainnet-beta.solana.com"
WSOL="So11111111111111111111111111111111111111112"; USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
TOKEN_PROGS={"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA","TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"}
def rpc(method,params):
    for i in range(5):
        try:
            r=urllib.request.Request(RPC,data=json.dumps({"jsonrpc":"2.0","id":1,"method":method,"params":params}).encode(),headers={"Content-Type":"application/json","User-Agent":"Mozilla/5.0"})
            d=json.load(urllib.request.urlopen(r,timeout=30))
            if "error" in d: raise Exception(d["error"])
            return d["result"]
        except Exception as e:
            time.sleep(2+i*2); err=e
    return {"_err":str(err)}
def get(u):
    r=urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0","Accept":"application/json"})
    return json.load(urllib.request.urlopen(r,timeout=30))
def sol_price():
    return get("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd")["solana"]["usd"]
def quote_side(pool, quote_mint):
    acc=rpc("getAccountInfo",[pool,{"encoding":"base64"}])
    if not acc or "_err" in acc or not acc.get("value"): return {"error":"pool account not found"}
    v=acc["value"]; data=base64.b64decode(v["data"][0]); owner=v["owner"]; lamports=v["lamports"]
    cands=list(dict.fromkeys(base58.b58encode(data[i:i+32]).decode() for i in range(0,max(0,len(data)-31))))
    found=[]
    for i in range(0,len(cands),100):
        res=rpc("getMultipleAccounts",[cands[i:i+100],{"encoding":"jsonParsed"}])
        if "_err" in res: continue
        for k,a in zip(cands[i:i+100],res["value"]):
            if a and a.get("owner") in TOKEN_PROGS and isinstance(a["data"],dict):
                info=a["data"]["parsed"].get("info",{})
                if info.get("mint")==quote_mint and "tokenAmount" in info:
                    found.append({"vault":k,"amount":float(info["tokenAmount"]["uiAmount"] or 0),"authority":info.get("owner")})
        time.sleep(0.4)
    return {"program":owner,"pool_lamports":lamports,"data_len":len(data),"quote_vaults":found}
pools=json.load(open('/tmp/qrl_pools.json'))
strict={k:p for k,p in pools.items() if (p['base_symbol'] or '').upper()=="QRL" or "quantum resistant ledger" in (p['base_name'] or '').lower()}
sp=sol_price(); now=datetime.datetime.now(datetime.timezone.utc).isoformat()
out={"captured_at_utc":now,"captured_at_wat":datetime.datetime.now().isoformat(),"sol_usd_coingecko":sp,
     "method":"GeckoTerminal keyless /search/pools (QRL, Quantum Resistant Ledger, Quantum Resistant; network=solana; pages 1-3); kept pools whose base token symbol is QRL or name contains 'Quantum Resistant Ledger'. Quote-side reserve read from Solana mainnet public RPC: every 32-byte window of the pool account is tested as an account; token accounts holding the quote mint (WSOL/USDC) are the vaults. For pump.fun bonding curves, SOL sits as lamports in the curve account itself (not a token vault), so curve lamports minus rent are reported instead.",
     "coingecko_real_qrl":None,"pools":[]}
for k,p in sorted(strict.items(),key=lambda x:x[1]['created']):
    qm=p['quote_mint']; rec=dict(p)
    qs=quote_side(k,qm)
    rec["onchain"]=qs
    q_amt=None
    if qs.get("quote_vaults"):
        q_amt=max(x["amount"] for x in qs["quote_vaults"])
    elif p['dex']=="pump-fun" and "pool_lamports" in qs:
        q_amt=max(0,(qs["pool_lamports"]-2_000_000)/1e9); rec["onchain"]["note"]="bonding curve: SOL held as lamports in curve account (rent approx 0.002 SOL subtracted)"
    rec["quote_side_amount"]=q_amt
    rec["quote_side_usd"]= (q_amt*sp if qm==WSOL else q_amt) if q_amt is not None else None
    out["pools"].append(rec)
    print(p['created'][:16],p['dex'],p['base_mint'][:8],f"displayed=${p['displayed_liquidity_usd']:,.0f}","quote_side=",q_amt,qm[:4], f"(${rec['quote_side_usd']:,.0f})" if rec['quote_side_usd'] is not None else "", "vaults",len(qs.get("quote_vaults",[])) if isinstance(qs,dict) else qs)
json.dump(out,open('qrl-capture-2026-12-03.json','w'),indent=1)
