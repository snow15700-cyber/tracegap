// 자동 생성 파일 (npm run sample). 직접 고치지 마세요.
export default {
  "lots": [
    {
      "lot": "P-001",
      "part_no": "HB-M10x40-10.9",
      "heat_no": "H-24581",
      "qty_produced": "10000",
      "produced_date": "2026-11-25"
    },
    {
      "lot": "P-002",
      "part_no": "HB-M10x40-10.9",
      "heat_no": "H-24581",
      "qty_produced": "8000",
      "produced_date": "2026-11-26"
    }
  ],
  "outsourcing": [
    {
      "lot": "P-001",
      "process": "heat_treat",
      "vendor": "Daehan Heat Treatment",
      "qty_out": "10000",
      "qty_in": "10000",
      "date_out": "2026-11-27",
      "date_in": "2026-11-29"
    },
    {
      "lot": "P-002",
      "process": "heat_treat",
      "vendor": "Daehan Heat Treatment",
      "qty_out": "8000",
      "qty_in": "8000",
      "date_out": "2026-11-27",
      "date_in": "2026-11-29"
    },
    {
      "lot": "P-001",
      "process": "plating",
      "vendor": "Hanbit Plating",
      "qty_out": "10000",
      "qty_in": "10000",
      "date_out": "2026-11-29",
      "date_in": "2026-12-01"
    },
    {
      "lot": "P-002",
      "process": "plating",
      "vendor": "Hanbit Plating",
      "qty_out": "8000",
      "qty_in": "8000",
      "date_out": "2026-11-29",
      "date_in": "2026-12-01"
    },
    {
      "lot": "P-001",
      "process": "sorting",
      "vendor": "Jeongmil Sorting",
      "qty_out": "10000",
      "qty_in": "9500",
      "date_out": "2026-12-01",
      "date_in": "2026-12-03"
    },
    {
      "lot": "P-002",
      "process": "sorting",
      "vendor": "Jeongmil Sorting",
      "qty_out": "8000",
      "qty_in": "5000",
      "date_out": "2026-12-01",
      "date_in": "2026-12-03"
    }
  ],
  "shipments": [
    {
      "box": "BOX-001",
      "lot": "P-001",
      "sub_batch": "BK-01",
      "customer": "Customer A",
      "qty": "3000",
      "ship_date": "2026-12-04"
    },
    {
      "box": "BOX-009",
      "lot": "P-001",
      "sub_batch": "BK-03",
      "customer": "Customer A",
      "qty": "2000",
      "ship_date": "2026-12-04"
    },
    {
      "box": "BOX-005",
      "lot": "P-002",
      "sub_batch": "SR-302",
      "customer": "Customer B",
      "qty": "4000",
      "ship_date": "2026-12-05"
    }
  ],
  "vendorRecords": [
    {
      "vendor": "Daehan Heat Treatment",
      "process": "heat_treat",
      "in_lot": "P-001",
      "in_sub_batch": "",
      "out_batch": "HT-101",
      "out_basket": "BK-01",
      "qty_in": "6000",
      "qty_out": "6000",
      "qty_scrap": "0",
      "sent_to": "Hanbit Plating",
      "date": "2026-11-28",
      "process_cond": "860C 60min cycle C1",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "hardness 32.5 HRC pass",
      "note": ""
    },
    {
      "vendor": "Daehan Heat Treatment",
      "process": "heat_treat",
      "in_lot": "P-002",
      "in_sub_batch": "",
      "out_batch": "HT-101",
      "out_basket": "BK-02",
      "qty_in": "4000",
      "qty_out": "4000",
      "qty_scrap": "0",
      "sent_to": "Hanbit Plating",
      "date": "2026-11-28",
      "process_cond": "860C 60min cycle C1",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "hardness 32.3 HRC pass",
      "note": "furnace temperature alarm x1"
    },
    {
      "vendor": "Daehan Heat Treatment",
      "process": "heat_treat",
      "in_lot": "P-001",
      "in_sub_batch": "",
      "out_batch": "HT-102",
      "out_basket": "BK-03",
      "qty_in": "4000",
      "qty_out": "4000",
      "qty_scrap": "0",
      "sent_to": "Hanbit Plating",
      "date": "2026-11-28",
      "process_cond": "860C 60min cycle C2",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "hardness 35.0 HRC pass",
      "note": ""
    },
    {
      "vendor": "Daehan Heat Treatment",
      "process": "heat_treat",
      "in_lot": "P-002",
      "in_sub_batch": "",
      "out_batch": "HT-103",
      "out_basket": "BK-04",
      "qty_in": "4000",
      "qty_out": "4000",
      "qty_scrap": "0",
      "sent_to": "Hanbit Plating",
      "date": "2026-11-29",
      "process_cond": "860C 60min cycle C3",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "hardness 35.4 HRC pass",
      "note": ""
    },
    {
      "vendor": "Hanbit Plating",
      "process": "plating",
      "in_lot": "P-001",
      "in_sub_batch": "BK-01",
      "out_batch": "PL-201",
      "out_basket": "BK-01",
      "qty_in": "6000",
      "qty_out": "6000",
      "qty_scrap": "0",
      "sent_to": "Jeongmil Sorting",
      "date": "2026-11-30",
      "process_cond": "Zn-Ni 8um baking 200C 4h",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "thickness 8.2um pass",
      "note": ""
    },
    {
      "vendor": "Hanbit Plating",
      "process": "plating",
      "in_lot": "P-001",
      "in_sub_batch": "BK-03",
      "out_batch": "PL-201",
      "out_basket": "BK-03",
      "qty_in": "4000",
      "qty_out": "4000",
      "qty_scrap": "0",
      "sent_to": "Jeongmil Sorting",
      "date": "2026-11-30",
      "process_cond": "Zn-Ni 8um baking 200C 4h",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "thickness 8.1um pass",
      "note": ""
    },
    {
      "vendor": "Hanbit Plating",
      "process": "plating",
      "in_lot": "P-002",
      "in_sub_batch": "BK-02+BK-04",
      "out_batch": "PL-202",
      "out_basket": "",
      "qty_in": "8000",
      "qty_out": "8000",
      "qty_scrap": "0",
      "sent_to": "Jeongmil Sorting",
      "date": "2026-11-30",
      "process_cond": "Zn-Ni 8um baking 200C 4h",
      "reassembled_from": "BK-02+BK-04",
      "commingled": "N",
      "inspection": "thickness 8.3um pass",
      "note": ""
    },
    {
      "vendor": "Jeongmil Sorting",
      "process": "sorting",
      "in_lot": "P-001",
      "in_sub_batch": "BK-01",
      "out_batch": "SR-301",
      "out_basket": "BK-01",
      "qty_in": "6000",
      "qty_out": "5500",
      "qty_scrap": "0",
      "sent_to": "OUR_PLANT",
      "date": "2026-12-02",
      "process_cond": "eddy current + vision",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "pass",
      "note": ""
    },
    {
      "vendor": "Jeongmil Sorting",
      "process": "sorting",
      "in_lot": "P-001",
      "in_sub_batch": "BK-03",
      "out_batch": "SR-301",
      "out_basket": "BK-03",
      "qty_in": "4000",
      "qty_out": "4000",
      "qty_scrap": "0",
      "sent_to": "OUR_PLANT",
      "date": "2026-12-02",
      "process_cond": "eddy current + vision",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "pass",
      "note": ""
    },
    {
      "vendor": "Jeongmil Sorting",
      "process": "sorting",
      "in_lot": "P-002",
      "in_sub_batch": "PL-202",
      "out_batch": "SR-302",
      "out_basket": "",
      "qty_in": "5000",
      "qty_out": "5000",
      "qty_scrap": "0",
      "sent_to": "OUR_PLANT",
      "date": "2026-12-02",
      "process_cond": "eddy current + vision",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "pass",
      "note": ""
    },
    {
      "vendor": "Jeongmil Sorting",
      "process": "sorting",
      "in_lot": "P-002",
      "in_sub_batch": "PL-202",
      "out_batch": "SR-302",
      "out_basket": "",
      "qty_in": "3000",
      "qty_out": "0",
      "qty_scrap": "0",
      "sent_to": "VENDOR_HOLD",
      "date": "2026-12-02",
      "process_cond": "",
      "reassembled_from": "",
      "commingled": "N",
      "inspection": "",
      "note": "waiting for sorting"
    }
  ],
  "symptomMap": {
    "_comment": "불량 현상 → 의심 공정 (6장 ① A). 새 현상은 여기에 한 줄씩 추가",
    "fracture": [
      "heat_treat",
      "plating"
    ],
    "low_hardness": [
      "heat_treat"
    ],
    "rust": [
      "plating"
    ],
    "coating_peel": [
      "plating"
    ],
    "mixed_parts": [
      "sorting"
    ],
    "dimension_escape": [
      "sorting"
    ]
  },
  "processConfig": {
    "_comment": "공정 이름·순서. 볼트 말고 다른 제품이면 이 파일만 바꿔요. checks = 검사값이 기준 근처인지 보는 규칙",
    "product": "High-strength bolt M10 class 10.9",
    "processes": [
      {
        "id": "heat_treat",
        "label": "Heat treatment",
        "label_ko": "열처리",
        "checks": [
          {
            "name": "hardness",
            "pattern": "([0-9.]+)\\s*HRC",
            "min": 32,
            "max": 39,
            "near": 1
          }
        ]
      },
      {
        "id": "plating",
        "label": "Plating",
        "label_ko": "도금",
        "checks": [
          {
            "name": "thickness",
            "pattern": "([0-9.]+)\\s*um",
            "min": 8,
            "max": 12,
            "near": 0.05
          }
        ]
      },
      {
        "id": "sorting",
        "label": "Sorting",
        "label_ko": "선별",
        "checks": []
      }
    ],
    "special_destinations": {
      "OUR_PLANT": "returned to our plant",
      "VENDOR_HOLD": "held at vendor"
    }
  },
  "pastCases": [
    {
      "case": "QA-101",
      "closed": "2025-03-14",
      "symptom": "fracture",
      "process": "heat_treat",
      "vendor": "Daehan Heat Treatment",
      "batch": "HT-044",
      "affected_qty": 12000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 300,
      "actions": "customer containment, 100% hardness re-test",
      "days_to_close": 9,
      "root_cause": "furnace thermocouple drift"
    },
    {
      "case": "QA-117",
      "closed": "2025-06-02",
      "symptom": "low_hardness",
      "process": "heat_treat",
      "vendor": "Daehan Heat Treatment",
      "batch": "HT-071",
      "affected_qty": 6000,
      "precision_loss_qty": 2000,
      "unknown_qty_at_start": 0,
      "actions": "re-heat-treat at vendor",
      "days_to_close": 6,
      "root_cause": "short soaking time on night shift"
    },
    {
      "case": "QA-123",
      "closed": "2025-07-21",
      "symptom": "rust",
      "process": "plating",
      "vendor": "Hanbit Plating",
      "batch": "PL-118",
      "affected_qty": 9000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 0,
      "actions": "re-plating, salt spray test",
      "days_to_close": 5,
      "root_cause": "thin coating, bath concentration low"
    },
    {
      "case": "QA-130",
      "closed": "2025-08-30",
      "symptom": "fracture",
      "process": "plating",
      "vendor": "Hanbit Plating",
      "batch": "PL-131",
      "affected_qty": 15000,
      "precision_loss_qty": 5000,
      "unknown_qty_at_start": 800,
      "actions": "scrap, customer replacement",
      "days_to_close": 14,
      "root_cause": "hydrogen embrittlement, baking skipped"
    },
    {
      "case": "QA-138",
      "closed": "2025-10-11",
      "symptom": "mixed_parts",
      "process": "sorting",
      "vendor": "Jeongmil Sorting",
      "batch": "SR-210",
      "affected_qty": 4000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 0,
      "actions": "re-sorting",
      "days_to_close": 3,
      "root_cause": "line clearance missed"
    },
    {
      "case": "QA-145",
      "closed": "2025-12-05",
      "symptom": "coating_peel",
      "process": "plating",
      "vendor": "Hanbit Plating",
      "batch": "PL-160",
      "affected_qty": 7000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 200,
      "actions": "re-plating",
      "days_to_close": 7,
      "root_cause": "poor degreasing"
    },
    {
      "case": "QA-152",
      "closed": "2026-02-19",
      "symptom": "low_hardness",
      "process": "heat_treat",
      "vendor": "Daehan Heat Treatment",
      "batch": "HT-098",
      "affected_qty": 8000,
      "precision_loss_qty": 4000,
      "unknown_qty_at_start": 0,
      "actions": "100% hardness re-test, re-heat-treat",
      "days_to_close": 8,
      "root_cause": "furnace temperature alarm ignored"
    },
    {
      "case": "QA-160",
      "closed": "2026-05-08",
      "symptom": "dimension_escape",
      "process": "sorting",
      "vendor": "Jeongmil Sorting",
      "batch": "SR-255",
      "affected_qty": 3000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 100,
      "actions": "customer sorting, camera recalibration",
      "days_to_close": 4,
      "root_cause": "vision camera out of calibration"
    },
    {
      "case": "QA-171",
      "closed": "2026-09-23",
      "symptom": "fracture",
      "process": "heat_treat",
      "vendor": "Seoul Thermal",
      "batch": "ST-12",
      "affected_qty": 5000,
      "precision_loss_qty": 0,
      "unknown_qty_at_start": 0,
      "actions": "scrap",
      "days_to_close": 6,
      "root_cause": "quench oil contamination"
    }
  ]
};
