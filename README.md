# Self-Evolving Multi-Domain AI Agent — Starter Kit

ຊຸດໂຄງສ້າງເລີ່ມຕົ້ນແບບ **Terminal-First & Zero-Infra Cost (\$0/month)** ສຳລັບເຊື່ອມຕໍ່ກັບ **Antigravity CLI** (ແຜນ Free ຫຼື Google AI Pro).

## 1. Quickstart (Linux CachyOS/Arch & Windows PowerShell)

### ຂັ້ນຕອນທີ 1: ເປີດ Docker Services (SearXNG + PostgreSQL pgvector + Sandbox)
```bash
docker compose up -d
docker compose ps
```

### ຂັ້ນຕອນທີ 2: ທົດສອບ Web Search ຟຣີ (SearXNG) & ຖານຂໍ້ມູນ Memory
```bash
curl "http://localhost:8888/search?q=mcp+protocol&format=json" | head -c 250
docker exec -it agent_memory_db psql -U agent -d agent_memory -c "\dt"
```

### ຂັ້ນຕອນທີ 3: ຕັ້ງຄ່າ Git Branch & Verifier
```bash
git init
git add .
git commit -m "chore: bootstrap immutable core and starter roles"
chmod +x core/verify.sh
./core/verify.sh
```

### ຂັ້ນຕອນທີ 4: ເຊື່ອມຕໍ່ Antigravity CLI
1. ຕິດຕັ້ງ Antigravity CLI ແລ້ວ Login ດ້ວຍບັນຊີ Google ຂອງເຈົ້າ.
2. ຄັດລອກ `mcp_config.json` ໄປໃສ່ Config directory ຂອງ Antigravity CLI (ປັບ Path ໃຫ້ກົງກັບເຄື່ອງເຈົ້າ).
3. ເລີ່ມສັ່ງງານໂດຍອ້າງອີງ `.agents/roles/orchestrator.yaml` ແລະ `.agents/skills/00-plan-before-code.md`.

## 2. ກົດເຫຼັກຂອງ Repo ນີ້
- ໂຟນເດີ `core/` ແມ່ນ **Immutable Core**: ຫ້າມ Agent ແກ້ໄຂເອງ ມີແຕ່ເຈົ້າແກ້ໄດ້.
- ໂຟນເດີ `.agents/` ແລະ `tools/custom/` ແມ່ນ **Self-Evolving Outer Ring**: Agent ສ້າງ ແລະ ປັບປຸງເອງໄດ້ໃນ Shadow Branch ໂດຍຕ້ອງຜ່ານ `./core/verify.sh` ກ່ອນ Promote.
