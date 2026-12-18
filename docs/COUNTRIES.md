# 出生国・地域の一覧と抽選確率

このファイルは tools/write_country_list.mjs で生成される。

- 出典: United Nations, Department of Economic and Social Affairs, Population Division (2024). World Population Prospects 2024. https://population.un.org/wpp/
- 基準年: 2023年（推計値）／変数: births (annual number of live births)
- 単位: 人（元データは千人単位。1000倍して整数に丸めた）
- 収録: 236件（海外235件、海外の出生数合計 131,360,375人）
- 除外: Holy See（コード336）— WPP 2024 に2023年の出生数推計がないため除外（ゼロや均等配分で補完しない）

| # | 国・地域 | 英語名（国連） | M49 | 年間出生数（人） | 出現確率（％） | 所得区分 |
|---:|---|---|---:|---:|---:|---|
| 1 | インド | India | 356 | 23,219,489 | 8.838 | lower_middle |
| 2 | 中国 | China | 156 | 8,899,881 | 3.388 | upper_middle |
| 3 | ナイジェリア | Nigeria | 566 | 7,509,758 | 2.858 | lower_middle |
| 4 | パキスタン | Pakistan | 586 | 6,882,058 | 2.620 | lower_middle |
| 5 | インドネシア | Indonesia | 360 | 4,482,359 | 1.706 | upper_middle |
| 6 | コンゴ民主共和国 | Democratic Republic of the Congo | 180 | 4,369,683 | 1.663 | low |
| 7 | エチオピア | Ethiopia | 231 | 4,105,685 | 1.563 | low |
| 8 | アメリカ合衆国 | United States of America | 840 | 3,657,476 | 1.392 | high |
| 9 | バングラデシュ | Bangladesh | 50 | 3,489,953 | 1.328 | lower_middle |
| 10 | ブラジル | Brazil | 76 | 2,601,670 | 0.990 | upper_middle |
| 11 | エジプト | Egypt | 818 | 2,405,717 | 0.916 | lower_middle |
| 12 | タンザニア | United Republic of Tanzania | 834 | 2,346,391 | 0.893 | lower_middle |
| 13 | メキシコ | Mexico | 484 | 2,037,689 | 0.776 | upper_middle |
| 14 | フィリピン | Philippines | 608 | 1,840,477 | 0.701 | lower_middle |
| 15 | ウガンダ | Uganda | 800 | 1,712,750 | 0.652 | low |
| 16 | スーダン | Sudan | 729 | 1,682,049 | 0.640 | low |
| 17 | ケニア | Kenya | 404 | 1,499,998 | 0.571 | lower_middle |
| 18 | アフガニスタン | Afghanistan | 4 | 1,469,029 | 0.559 | low |
| 19 | ベトナム | Viet Nam | 704 | 1,387,961 | 0.528 | lower_middle |
| 20 | イエメン | Yemen | 887 | 1,386,914 | 0.528 | low |
| 21 | アンゴラ | Angola | 24 | 1,381,370 | 0.526 | lower_middle |
| 22 | ロシア | Russian Federation | 643 | 1,297,207 | 0.494 | upper_middle |
| 23 | モザンビーク | Mozambique | 508 | 1,260,855 | 0.480 | low |
| 24 | 南アフリカ | South Africa | 710 | 1,186,793 | 0.452 | upper_middle |
| 25 | イラン | Iran (Islamic Republic of) | 364 | 1,173,463 | 0.447 | lower_middle |
| 26 | イラク | Iraq | 368 | 1,159,682 | 0.441 | upper_middle |
| 27 | ニジェール | Niger | 562 | 1,095,892 | 0.417 | low |
| 28 | トルコ | Turkiye | 792 | 1,072,014 | 0.408 | upper_middle |
| 29 | マダガスカル | Madagascar | 450 | 1,001,244 | 0.381 | low |
| 30 | コートジボワール | Cote d'Ivoire | 384 | 997,001 | 0.379 | lower_middle |
| 31 | カメルーン | Cameroon | 120 | 957,392 | 0.364 | lower_middle |
| 32 | マリ | Mali | 466 | 951,445 | 0.362 | low |
| 33 | ウズベキスタン | Uzbekistan | 860 | 943,547 | 0.359 | lower_middle |
| 34 | アルジェリア | Algeria | 12 | 905,981 | 0.345 | lower_middle |
| 35 | ミャンマー | Myanmar | 104 | 903,822 | 0.344 | lower_middle |
| 36 | ガーナ | Ghana | 288 | 888,947 | 0.338 | lower_middle |
| 37 | チャド | Chad | 148 | 819,054 | 0.312 | low |
| 38 | ソマリア | Somalia | 706 | 788,763 | 0.300 | low |
| 39 | 日本 | Japan | 392 | 749,884 | 50.000 | high |
| 40 | ブルキナファソ | Burkina Faso | 854 | 728,612 | 0.277 | low |
| 41 | ドイツ | Germany | 276 | 719,249 | 0.274 | high |
| 42 | コロンビア | Colombia | 170 | 705,009 | 0.268 | upper_middle |
| 43 | イギリス | United Kingdom | 826 | 688,388 | 0.262 | high |
| 44 | ザンビア | Zambia | 894 | 685,565 | 0.261 | lower_middle |
| 45 | マラウイ | Malawi | 454 | 662,289 | 0.252 | low |
| 46 | フランス | France | 250 | 638,891 | 0.243 | high |
| 47 | モロッコ | Morocco | 504 | 629,832 | 0.240 | lower_middle |
| 48 | タイ | Thailand | 764 | 591,200 | 0.225 | upper_middle |
| 49 | ネパール | Nepal | 524 | 574,297 | 0.219 | lower_middle |
| 50 | サウジアラビア | Saudi Arabia | 682 | 546,038 | 0.208 | high |
| 51 | ペルー | Peru | 604 | 539,623 | 0.205 | upper_middle |
| 52 | セネガル | Senegal | 686 | 531,890 | 0.202 | lower_middle |
| 53 | シリア | Syrian Arab Republic | 760 | 521,601 | 0.199 | low |
| 54 | アルゼンチン | Argentina | 32 | 503,823 | 0.192 | upper_middle |
| 55 | ジンバブエ | Zimbabwe | 716 | 496,917 | 0.189 | lower_middle |
| 56 | ギニア | Guinea | 324 | 487,595 | 0.186 | lower_middle |
| 57 | ベナン | Benin | 204 | 478,062 | 0.182 | lower_middle |
| 58 | ブルンジ | Burundi | 108 | 460,882 | 0.175 | low |
| 59 | マレーシア | Malaysia | 458 | 435,989 | 0.166 | upper_middle |
| 60 | ベネズエラ | Venezuela (Bolivarian Republic of) | 862 | 426,984 | 0.163 | none |
| 61 | カザフスタン | Kazakhstan | 398 | 409,417 | 0.156 | upper_middle |
| 62 | ルワンダ | Rwanda | 646 | 395,578 | 0.151 | low |
| 63 | イタリア | Italy | 380 | 384,627 | 0.146 | high |
| 64 | グアテマラ | Guatemala | 320 | 377,167 | 0.144 | upper_middle |
| 65 | カンボジア | Cambodia | 116 | 361,586 | 0.138 | lower_middle |
| 66 | カナダ | Canada | 124 | 356,745 | 0.136 | high |
| 67 | 朝鮮民主主義人民共和国 | Dem. People's Republic of Korea | 408 | 342,038 | 0.130 | low |
| 68 | スペイン | Spain | 724 | 336,821 | 0.128 | high |
| 69 | 南スーダン | South Sudan | 728 | 328,308 | 0.125 | low |
| 70 | スリランカ | Sri Lanka | 144 | 324,102 | 0.123 | lower_middle |
| 71 | ポーランド | Poland | 616 | 317,916 | 0.121 | high |
| 72 | オーストラリア | Australia | 36 | 304,340 | 0.116 | high |
| 73 | トーゴ | Togo | 768 | 289,759 | 0.110 | low |
| 74 | タジキスタン | Tajikistan | 762 | 271,420 | 0.103 | lower_middle |
| 75 | エクアドル | Ecuador | 218 | 270,300 | 0.103 | upper_middle |
| 76 | ボリビア | Bolivia (Plurinational State of) | 68 | 260,151 | 0.09902 | lower_middle |
| 77 | シエラレオネ | Sierra Leone | 694 | 258,903 | 0.09855 | low |
| 78 | ハイチ | Haiti | 332 | 258,348 | 0.09834 | lower_middle |
| 79 | パプアニューギニア | Papua New Guinea | 598 | 255,331 | 0.09719 | lower_middle |
| 80 | 中央アフリカ共和国 | Central African Republic | 140 | 238,858 | 0.09092 | low |
| 81 | 大韓民国 | Republic of Korea | 410 | 236,394 | 0.08998 | high |
| 82 | ヨルダン | Jordan | 400 | 235,776 | 0.08974 | lower_middle |
| 83 | ホンジュラス | Honduras | 340 | 233,793 | 0.08899 | lower_middle |
| 84 | ウクライナ | Ukraine | 804 | 212,231 | 0.08078 | lower_middle |
| 85 | ドミニカ共和国 | Dominican Republic | 214 | 203,183 | 0.07734 | upper_middle |
| 86 | コンゴ共和国 | Congo | 178 | 189,365 | 0.07208 | lower_middle |
| 87 | ルーマニア | Romania | 642 | 183,623 | 0.06989 | high |
| 88 | チリ | Chile | 152 | 176,196 | 0.06707 | high |
| 89 | モーリタニア | Mauritania | 478 | 172,885 | 0.06581 | lower_middle |
| 90 | イスラエル | Israel | 376 | 172,312 | 0.06559 | high |
| 91 | リベリア | Liberia | 430 | 170,065 | 0.06473 | low |
| 92 | オランダ | Netherlands | 528 | 167,842 | 0.06389 | high |
| 93 | チュニジア | Tunisia | 788 | 167,729 | 0.06384 | lower_middle |
| 94 | ラオス | Lao People's Democratic Republic | 418 | 163,043 | 0.06206 | lower_middle |
| 95 | トルクメニスタン | Turkmenistan | 795 | 160,100 | 0.06094 | upper_middle |
| 96 | キルギス | Kyrgyzstan | 417 | 150,759 | 0.05738 | lower_middle |
| 97 | パレスチナ | State of Palestine | 275 | 146,384 | 0.05572 | upper_middle |
| 98 | パラグアイ | Paraguay | 600 | 136,778 | 0.05206 | upper_middle |
| 99 | 台湾 | China, Taiwan Province of China | 158 | 132,404 | 0.05040 | high |
| 100 | ニカラグア | Nicaragua | 558 | 132,214 | 0.05032 | lower_middle |
| 101 | アゼルバイジャン | Azerbaijan | 31 | 125,136 | 0.04763 | upper_middle |
| 102 | リビア | Libya | 434 | 124,371 | 0.04734 | upper_middle |
| 103 | アラブ首長国連邦 | United Arab Emirates | 784 | 104,015 | 0.03959 | high |
| 104 | ベルギー | Belgium | 56 | 101,686 | 0.03870 | high |
| 105 | エルサルバドル | El Salvador | 222 | 99,428 | 0.03785 | upper_middle |
| 106 | エリトリア | Eritrea | 232 | 99,058 | 0.03770 | low |
| 107 | スウェーデン | Sweden | 752 | 97,915 | 0.03727 | high |
| 108 | キューバ | Cuba | 192 | 95,938 | 0.03652 | upper_middle |
| 109 | レバノン | Lebanon | 422 | 93,205 | 0.03548 | lower_middle |
| 110 | チェコ | Czechia | 203 | 91,845 | 0.03496 | high |
| 111 | ポルトガル | Portugal | 620 | 86,646 | 0.03298 | high |
| 112 | ハンガリー | Hungary | 348 | 85,373 | 0.03250 | high |
| 113 | オマーン | Oman | 512 | 85,065 | 0.03238 | high |
| 114 | スイス | Switzerland | 756 | 83,702 | 0.03186 | high |
| 115 | ガンビア | Gambia | 270 | 82,092 | 0.03125 | low |
| 116 | オーストリア | Austria | 40 | 77,054 | 0.02933 | high |
| 117 | ナミビア | Namibia | 516 | 76,715 | 0.02920 | upper_middle |
| 118 | ギリシャ | Greece | 300 | 73,661 | 0.02804 | high |
| 119 | パナマ | Panama | 591 | 71,469 | 0.02720 | high |
| 120 | ガボン | Gabon | 266 | 68,745 | 0.02617 | upper_middle |
| 121 | ベラルーシ | Belarus | 112 | 65,050 | 0.02476 | upper_middle |
| 122 | モンゴル | Mongolia | 496 | 65,019 | 0.02475 | lower_middle |
| 123 | ギニアビサウ | Guinea-Bissau | 624 | 64,679 | 0.02462 | low |
| 124 | ブルガリア | Bulgaria | 100 | 62,645 | 0.02384 | upper_middle |
| 125 | ボツワナ | Botswana | 72 | 61,294 | 0.02333 | upper_middle |
| 126 | セルビア | Serbia | 688 | 59,840 | 0.02278 | upper_middle |
| 127 | ニュージーランド | New Zealand | 554 | 59,236 | 0.02255 | high |
| 128 | デンマーク | Denmark | 208 | 57,810 | 0.02200 | high |
| 129 | レソト | Lesotho | 426 | 55,728 | 0.02121 | lower_middle |
| 130 | 赤道ギニア | Equatorial Guinea | 226 | 54,694 | 0.02082 | upper_middle |
| 131 | アイルランド | Ireland | 372 | 53,268 | 0.02028 | high |
| 132 | スロバキア | Slovakia | 703 | 52,271 | 0.01990 | high |
| 133 | コスタリカ | Costa Rica | 188 | 51,969 | 0.01978 | upper_middle |
| 134 | ノルウェー | Norway | 578 | 51,545 | 0.01962 | high |
| 135 | クウェート | Kuwait | 414 | 49,342 | 0.01878 | high |
| 136 | シンガポール | Singapore | 702 | 47,472 | 0.01807 | high |
| 137 | ジョージア | Georgia | 268 | 43,765 | 0.01666 | upper_middle |
| 138 | フィンランド | Finland | 246 | 43,556 | 0.01658 | high |
| 139 | 香港 | China, Hong Kong SAR | 344 | 41,294 | 0.01572 | high |
| 140 | アルメニア | Armenia | 51 | 34,668 | 0.01320 | upper_middle |
| 141 | ウルグアイ | Uruguay | 858 | 33,443 | 0.01273 | high |
| 142 | ジャマイカ | Jamaica | 388 | 33,007 | 0.01256 | upper_middle |
| 143 | モルドバ | Republic of Moldova | 498 | 32,986 | 0.01256 | upper_middle |
| 144 | クロアチア | Croatia | 191 | 31,446 | 0.01197 | high |
| 145 | 東ティモール | Timor-Leste | 626 | 30,561 | 0.01163 | lower_middle |
| 146 | エスワティニ | Eswatini | 748 | 29,622 | 0.01128 | lower_middle |
| 147 | カタール | Qatar | 634 | 29,516 | 0.01123 | high |
| 148 | アルバニア | Albania | 8 | 28,803 | 0.01096 | upper_middle |
| 149 | ボスニア・ヘルツェゴビナ | Bosnia and Herzegovina | 70 | 24,569 | 0.00935 | upper_middle |
| 150 | コモロ | Comoros | 174 | 24,366 | 0.00927 | lower_middle |
| 151 | ジブチ | Djibouti | 262 | 23,946 | 0.00911 | lower_middle |
| 152 | ソロモン諸島 | Solomon Islands | 90 | 21,548 | 0.00820 | lower_middle |
| 153 | リトアニア | Lithuania | 440 | 21,434 | 0.00816 | high |
| 154 | コソボ | Kosovo (under UNSC res. 1244) | 412 | 20,514 | 0.00781 | upper_middle |
| 155 | バーレーン | Bahrain | 48 | 19,558 | 0.00744 | high |
| 156 | プエルトリコ | Puerto Rico | 630 | 18,851 | 0.00718 | high |
| 157 | スロベニア | Slovenia | 705 | 17,902 | 0.00681 | high |
| 158 | 北マケドニア | North Macedonia | 807 | 16,878 | 0.00642 | upper_middle |
| 159 | ガイアナ | Guyana | 328 | 16,764 | 0.00638 | high |
| 160 | フィジー | Fiji | 242 | 16,631 | 0.00633 | upper_middle |
| 161 | トリニダード・トバゴ | Trinidad and Tobago | 780 | 16,094 | 0.00613 | high |
| 162 | キプロス | Cyprus | 196 | 14,524 | 0.00553 | high |
| 163 | ラトビア | Latvia | 428 | 14,250 | 0.00542 | high |
| 164 | レユニオン | Reunion | 638 | 12,003 | 0.00457 | high |
| 165 | モーリシャス | Mauritius | 480 | 11,804 | 0.00449 | upper_middle |
| 166 | マヨット | Mayotte | 175 | 11,186 | 0.00426 | high |
| 167 | エストニア | Estonia | 233 | 11,036 | 0.00420 | high |
| 168 | スリナム | Suriname | 740 | 10,879 | 0.00414 | upper_middle |
| 169 | ブータン | Bhutan | 64 | 9,958 | 0.00379 | lower_middle |
| 170 | バヌアツ | Vanuatu | 548 | 8,988 | 0.00342 | lower_middle |
| 171 | 西サハラ | Western Sahara | 732 | 8,987 | 0.00342 | none |
| 172 | フランス領ギアナ | French Guiana | 254 | 7,707 | 0.00293 | high |
| 173 | ベリーズ | Belize | 84 | 7,410 | 0.00282 | upper_middle |
| 174 | モンテネグロ | Montenegro | 499 | 6,981 | 0.00266 | upper_middle |
| 175 | ルクセンブルク | Luxembourg | 442 | 6,946 | 0.00264 | high |
| 176 | サントメ・プリンシペ | Sao Tome and Principe | 678 | 6,507 | 0.00248 | lower_middle |
| 177 | カーボベルデ | Cabo Verde | 132 | 6,440 | 0.00245 | lower_middle |
| 178 | ブルネイ | Brunei Darussalam | 96 | 6,237 | 0.00237 | high |
| 179 | モルディブ | Maldives | 462 | 5,795 | 0.00221 | upper_middle |
| 180 | サモア | Samoa | 882 | 5,503 | 0.00209 | lower_middle |
| 181 | マカオ | China, Macao SAR | 446 | 4,515 | 0.00172 | high |
| 182 | アイスランド | Iceland | 352 | 4,347 | 0.00165 | high |
| 183 | バハマ | Bahamas | 44 | 4,335 | 0.00165 | high |
| 184 | グアドループ | Guadeloupe | 312 | 4,233 | 0.00161 | none |
| 185 | マルタ | Malta | 470 | 4,213 | 0.00160 | high |
| 186 | ニューカレドニア | New Caledonia | 540 | 4,134 | 0.00157 | high |
| 187 | マルティニーク | Martinique | 474 | 3,728 | 0.00142 | high |
| 188 | キリバス | Kiribati | 296 | 3,421 | 0.00130 | lower_middle |
| 189 | バルバドス | Barbados | 52 | 3,155 | 0.00120 | high |
| 190 | フランス領ポリネシア | French Polynesia | 258 | 3,066 | 0.00117 | high |
| 191 | グアム | Guam | 316 | 2,941 | 0.00112 | high |
| 192 | ミクロネシア連邦 | Micronesia (Fed. States of) | 583 | 2,512 | 0.00096 | lower_middle |
| 193 | トンガ | Tonga | 776 | 2,418 | 0.00092 | upper_middle |
| 194 | セントルシア | Saint Lucia | 662 | 2,019 | 0.00077 | upper_middle |
| 195 | セーシェル | Seychelles | 690 | 1,744 | 0.00066 | high |
| 196 | キュラソー | Curacao | 531 | 1,394 | 0.00053 | high |
| 197 | グレナダ | Grenada | 308 | 1,371 | 0.00052 | upper_middle |
| 198 | セントビンセントおよびグレナディーン諸島 | Saint Vincent and the Grenadines | 670 | 1,232 | 0.00047 | upper_middle |
| 199 | アンティグア・バーブーダ | Antigua and Barbuda | 28 | 1,106 | 0.00042 | high |
| 200 | アルバ | Aruba | 533 | 1,020 | 0.00039 | high |
| 201 | アメリカ領ヴァージン諸島 | United States Virgin Islands | 850 | 959 | 0.00037 | high |
| 202 | ケイマン諸島 | Cayman Islands | 136 | 865 | 0.00033 | high |
| 203 | ジャージー | Jersey | 832 | 853 | 0.00032 | high |
| 204 | マーシャル諸島 | Marshall Islands | 584 | 821 | 0.00031 | upper_middle |
| 205 | グリーンランド | Greenland | 304 | 789 | 0.00030 | high |
| 206 | ドミニカ国 | Dominica | 212 | 738 | 0.00028 | upper_middle |
| 207 | アメリカ領サモア | American Samoa | 16 | 731 | 0.00028 | high |
| 208 | マン島 | Isle of Man | 833 | 702 | 0.00027 | high |
| 209 | フェロー諸島 | Faroe Islands | 234 | 690 | 0.00026 | high |
| 210 | 北マリアナ諸島 | Northern Mariana Islands | 580 | 583 | 0.00022 | high |
| 211 | アンドラ | Andorra | 20 | 555 | 0.00021 | high |
| 212 | セントクリストファー・ネイビス | Saint Kitts and Nevis | 659 | 549 | 0.00021 | high |
| 213 | ガーンジー | Guernsey | 831 | 521 | 0.00020 | high |
| 214 | バミューダ | Bermuda | 60 | 521 | 0.00020 | high |
| 215 | タークス・カイコス諸島 | Turks and Caicos Islands | 796 | 496 | 0.00019 | high |
| 216 | サン・マルタン（フランス領） | Saint Martin (French part) | 663 | 470 | 0.00018 | high |
| 217 | ジブラルタル | Gibraltar | 292 | 464 | 0.00018 | high |
| 218 | シント・マールテン（オランダ領） | Sint Maarten (Dutch part) | 534 | 390 | 0.00015 | high |
| 219 | リヒテンシュタイン | Liechtenstein | 438 | 371 | 0.00014 | high |
| 220 | モナコ | Monaco | 492 | 368 | 0.00014 | high |
| 221 | イギリス領ヴァージン諸島 | British Virgin Islands | 92 | 325 | 0.00012 | high |
| 222 | ナウル | Nauru | 520 | 303 | 0.00012 | high |
| 223 | ボネール、シント・ユースタティウス、サバ | Bonaire, Sint Eustatius and Saba | 535 | 280 | 0.00011 | none |
| 224 | ツバル | Tuvalu | 798 | 226 | 0.00009 | upper_middle |
| 225 | サンマリノ | San Marino | 674 | 200 | 0.00008 | high |
| 226 | パラオ | Palau | 585 | 193 | 0.00007 | upper_middle |
| 227 | クック諸島 | Cook Islands | 184 | 178 | 0.00007 | none |
| 228 | アンギラ | Anguilla | 660 | 130 | 0.00005 | none |
| 229 | ウォリス・フツナ | Wallis and Futuna Islands | 876 | 98 | 0.00004 | none |
| 230 | サン・バルテルミー | Saint-Barthelemy | 652 | 53 | 0.00002 | high |
| 231 | トケラウ | Tokelau | 772 | 47 | 0.00002 | none |
| 232 | セントヘレナ | Saint Helena | 654 | 39 | 0.00001 | none |
| 233 | フォークランド諸島 | Falkland Islands (Malvinas) | 238 | 39 | 0.00001 | none |
| 234 | モントセラト | Montserrat | 500 | 39 | 0.00001 | none |
| 235 | サンピエール島・ミクロン島 | Saint Pierre and Miquelon | 666 | 30 | 0.00001 | high |
| 236 | ニウエ | Niue | 570 | 25 | 0.00001 | none |
