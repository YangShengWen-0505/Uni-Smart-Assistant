/*
 * 範例資料（純邏輯，不含 DOM）
 * 「載入範例」按下後，產生一整組可直接查看的資料：已選課程（含學期）、每門課的成績、
 * 目標方案與學分設定。三個範例對應規劃.md 的三種角色（A 快要被當、B 要拿書卷獎、C 成績中位數）。
 * 課程資料為示範用的固定內容（不依賴任何外部資料）；入學學年依目前日期推算，讓範例維持二年級。
 * 同時供瀏覽器（frontend/index.html）與 Node 測試（tests/）使用。
 */
(function (root) {
  'use strict';

  var SC = (typeof module !== 'undefined' && module.exports)
    ? require('./student.js')
    : root.StudentCore;

  /** 範例年級：二年級，入學學年由目前日期推算 */
  var EXAMPLE_GRADE = '2';

  /**
   * 三種角色的範例資料。
   * courses：term 為學期 key（年級-學期，例如 1-1 為一上）；grades 為每門課的成績（期中 30、期末 60、出席 10）。
   *   A 快要被當：修課少（3 門、8 學分），一上、一下都低於年級下限；期中考偏低，只有一門通識已完成。
   *   B 要拿書卷獎：修滿三學期（12 門、33 學分），一上、一下已完成、二上進行中；成績高。
   *   C 成績中位數：一上 10 學分超過學期上限 8，一下只修 3 學分；一上已完成、成績中等。
   * 學期上限為示範值（學校規定尚待確認）。
   */
  var PERSONAS = {
    "A": {
      "label": "快要被當的大學生",
      "courses": [
        {
          "name": "微積分",
          "category": "必修",
          "credits": 3,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|S0325|微積分",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "35"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "哲學概論",
          "category": "通識",
          "credits": 2,
          "term": "1-1",
          "grade": "",
          "generalEd": true,
          "required": "必",
          "domainCodes": [
            null
          ],
          "lookupKey": "TNUVB|T0100|哲學概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "75"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "72"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "計算機概論",
          "category": "必修",
          "credits": 3,
          "term": "1-2",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E1173|計算機概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "50"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        }
      ],
      "grades": {
        "passLine": 60,
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "score": "20"
          },
          {
            "name": "期末考",
            "weight": 60,
            "score": ""
          },
          {
            "name": "出席",
            "weight": 10,
            "score": "100"
          }
        ]
      },
      "target": {
        "target": 60,
        "schemeNames": [
          "方案 A",
          "方案 B",
          "方案 C"
        ],
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "scores": [
              "20",
              "20",
              "20"
            ]
          },
          {
            "name": "期末考",
            "weight": 60,
            "scores": [
              "",
              "",
              ""
            ]
          },
          {
            "name": "出席",
            "weight": 10,
            "scores": [
              "100",
              "100",
              "100"
            ]
          }
        ]
      },
      "semesterLimit": 20
    },
    "B": {
      "label": "要拿書卷獎的大學生",
      "courses": [
        {
          "name": "微積分",
          "category": "必修",
          "credits": 3,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|S0325|微積分",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "92"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "88"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "程式語言(一)",
          "category": "必修",
          "credits": 4,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E3635|程式語言(一)",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "90"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "85"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "計算機實驗",
          "category": "必修",
          "credits": 1,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E3996|計算機實驗",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "95"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "90"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "哲學概論",
          "category": "通識",
          "credits": 2,
          "term": "1-1",
          "grade": "",
          "generalEd": true,
          "required": "必",
          "domainCodes": [
            null
          ],
          "lookupKey": "TNUVB|T0100|哲學概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "85"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "80"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "計算機概論",
          "category": "必修",
          "credits": 3,
          "term": "1-2",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E1173|計算機概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "88"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "84"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "程式語言(二)",
          "category": "必修",
          "credits": 4,
          "term": "1-2",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E3636|程式語言(二)",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "90"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "92"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "工程數學",
          "category": "選修",
          "credits": 3,
          "term": "1-2",
          "grade": "3",
          "generalEd": false,
          "required": "選",
          "domainCodes": [],
          "lookupKey": "TEIXB|E0034|工程數學",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "86"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "80"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "英文（一）",
          "category": "通識",
          "credits": 2,
          "term": "1-2",
          "grade": "1",
          "generalEd": true,
          "required": "必",
          "domainCodes": [
            null
          ],
          "lookupKey": "TGAEB|T0466|英文（一）",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "84"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "78"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "資料結構",
          "category": "必修",
          "credits": 3,
          "term": "2-1",
          "grade": "2",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E0650|資料結構",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "80"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "離散數學",
          "category": "必修",
          "credits": 3,
          "term": "2-1",
          "grade": "2",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|S0487|離散數學",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "78"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "統計學習",
          "category": "必修",
          "credits": 2,
          "term": "2-1",
          "grade": "2",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|S0951|統計學習",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "82"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "作業系統",
          "category": "必修",
          "credits": 3,
          "term": "2-1",
          "grade": "3",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E0175|作業系統",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "76"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        }
      ],
      "grades": {
        "passLine": 60,
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "score": "80"
          },
          {
            "name": "期末考",
            "weight": 60,
            "score": ""
          },
          {
            "name": "出席",
            "weight": 10,
            "score": "100"
          }
        ]
      },
      "target": {
        "target": 90,
        "schemeNames": [
          "方案 A",
          "方案 B",
          "方案 C"
        ],
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "scores": [
              "80",
              "80",
              "80"
            ]
          },
          {
            "name": "期末考",
            "weight": 60,
            "scores": [
              "",
              "",
              ""
            ]
          },
          {
            "name": "出席",
            "weight": 10,
            "scores": [
              "100",
              "100",
              "100"
            ]
          }
        ]
      },
      "semesterLimit": 20
    },
    "C": {
      "label": "成績中位數的大學生",
      "courses": [
        {
          "name": "微積分",
          "category": "必修",
          "credits": 3,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|S0325|微積分",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "65"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "70"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "程式語言(一)",
          "category": "必修",
          "credits": 4,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E3635|程式語言(一)",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "60"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "62"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "計算機實驗",
          "category": "必修",
          "credits": 1,
          "term": "1-1",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E3996|計算機實驗",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "70"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "68"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "哲學概論",
          "category": "通識",
          "credits": 2,
          "term": "1-1",
          "grade": "",
          "generalEd": true,
          "required": "必",
          "domainCodes": [
            null
          ],
          "lookupKey": "TNUVB|T0100|哲學概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "72"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": "66"
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        },
        {
          "name": "計算機概論",
          "category": "必修",
          "credits": 3,
          "term": "1-2",
          "grade": "1",
          "generalEd": false,
          "required": "必",
          "domainCodes": [],
          "lookupKey": "TEIXB|E1173|計算機概論",
          "grades": {
            "passLine": 60,
            "items": [
              {
                "name": "期中考",
                "weight": 30,
                "score": "58"
              },
              {
                "name": "期末考",
                "weight": 60,
                "score": ""
              },
              {
                "name": "出席",
                "weight": 10,
                "score": "100"
              }
            ]
          }
        }
      ],
      "grades": {
        "passLine": 60,
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "score": "60"
          },
          {
            "name": "期末考",
            "weight": 60,
            "score": ""
          },
          {
            "name": "出席",
            "weight": 10,
            "score": "100"
          }
        ]
      },
      "target": {
        "target": 70,
        "schemeNames": [
          "方案 A",
          "方案 B",
          "方案 C"
        ],
        "items": [
          {
            "name": "期中考",
            "weight": 30,
            "scores": [
              "60",
              "60",
              "60"
            ]
          },
          {
            "name": "期末考",
            "weight": 60,
            "scores": [
              "",
              "",
              ""
            ]
          },
          {
            "name": "出席",
            "weight": 10,
            "scores": [
              "100",
              "100",
              "100"
            ]
          }
        ]
      },
      "semesterLimit": 8
    }
  };

  /** 每個學期使用同一個上限（示範用） */
  function limitsFor(value) {
    var out = {};
    ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'].forEach(function (k) { out[k] = value; });
    return out;
  }

  /** 範例入學學年：讓範例維持二年級（目前學年 − 1） */
  function exampleEnrollYear(date) {
    return SC.academicYearOf(date) - (Number(EXAMPLE_GRADE) - 1);
  }

  /**
   * 建立範例資料（深拷貝，避免改到範例本身）。
   * @param {'A'|'B'|'C'} persona 角色
   * @param {Date} [date] 推算入學學年用的日期，預設今天
   * @returns {{error?:string, courses?:Array<object>, grades?:object, target?:object, settings?:object}}
   */
  function buildExample(persona, date) {
    var p = PERSONAS[persona];
    if (!p) return { error: '未知的範例角色：' + persona };
    var copy = JSON.parse(JSON.stringify(p));
    return {
      courses: copy.courses,
      grades: copy.grades,
      target: copy.target,
      settings: {
        profileGrade: EXAMPLE_GRADE,
        enrollYear: exampleEnrollYear(date || new Date()),
        onboarded: true,
        gradCredits: 128,
        semesterLimits: limitsFor(copy.semesterLimit)
      }
    };
  }

  var api = {
    EXAMPLE_GRADE: EXAMPLE_GRADE,
    PERSONAS: PERSONAS,
    buildExample: buildExample
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SampleCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
