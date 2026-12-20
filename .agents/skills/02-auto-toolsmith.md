# Skill: Auto-Toolsmith (ສ້າງ & ສ້ອມ Tool ອັດຕະໂນມັດ)

## ຂັ້ນຕອນ
1. ແຕກ Branch ໃໝ່: `git checkout -b shadow/tool-<name>`.
2. ຂຽນ Tool ໃໝ່ໃນ `tools/custom/<name>.py` ໂດຍໃຫ້ຮັບ Input/Output ແບບ JSON ທີ່ຊັດເຈນ.
3. ຂຽນ Unit Test ໃນ `tools/custom/test_<name>.py` (ຢ່າງໜ້ອຍ 1 Happy Path + 1 Edge Case).
4. ລັນ `./core/verify.sh` ໃນ Docker Sandbox.
5. ຖ້າຜ່ານ -> ລົງທະບຽນໃນ `tools/custom/registry.json` ແລະ ບັນທຶກລົງ `eval_runs`.
6. ຖ້າບໍ່ຜ່ານພາຍໃນ 3 ຮອບ -> Rollback Branch ແລ້ວສົ່ງ Error Log ໃຫ້ Reflector.
