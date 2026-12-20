# Weekly Agent Health Audit (15 ນາທີ/ອາທິດ)

- **Week of:** YYYY-MM-DD

## 1. ກວດ Roles & Skills ທີ່ Agent ສ້າງເອງ
- [ ] ກວດ `git log --stat --since="7 days ago" .agents/ tools/custom/`
- [ ] ມີ Role ຫຼື Skill ໃດຊ້ຳຊ້ອນ ຫຼື ຫຼົງທາງບໍ່? (Prune ຫຼື Merge)

## 2. ກວດສຸຂະພາບ Memory (`pgvector`)
- [ ] ກວດ `SELECT id, domain, title, confidence FROM playbooks WHERE active = true;`
- [ ] ປິດໃຊ້ງານ (`active = false`) Playbook ທີ່ລ້າສະໄໝ ຫຼື ຜິດພາດ

## 3. ກວດປະສິດທິພາບ & ໂຄຕ້າ
- [ ] ກວດ `SELECT role_id, total_runs, passed_runs FROM role_registry;`
- [ ] ປັບປຸງ Role ທີ່ມີອັດຕາຜ່ານຕ່ຳກວ່າ 80%
