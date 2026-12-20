# Skill: Self-Healing Loop (ແກ້ Error ເອງສູງສຸດ 3 ຮອບ)

## ກົດການແກ້ໄຂຕົວເອງ
- **ຮອບທີ 1:** ອ່ານ Stack Trace ຕົ້ນສະບັບ -> ລະບຸ Root Cause -> ແກ້ໄຂ -> ລັນ Test ໃໝ່.
- **ຮອບທີ 2:** ຖ້າຍັງ Fail ໃຫ້ຄົ້ນ Playbook ໃນ `pgvector` ຫຼື ຄົ້ນ Docs ຜ່ານ SearXNG -> ປ່ຽນວິທີແກ້ -> ລັນ Test.
- **ຮອບທີ 3:** ກວດສອບສົມມຸດຕິຖານທັງໝົດໃໝ່ (Inspect raw logs/schemas) -> ແກ້ໄຂ -> ລັນ Test.
- **ເກີນ 3 ຮອບ (Circuit Breaker):** ຢຸດທັນທີ! ຫ້າມວົນລູບຕໍ່. ໃຫ້ `Reflector` ສະຫຼຸບສິ່ງທີ່ລອງແລ້ວ + ສາເຫດທີ່ຕິດ ແລ້ວສົ່ງໃຫ້ຜູ້ໃຊ້ຕັດສິນໃຈ.
