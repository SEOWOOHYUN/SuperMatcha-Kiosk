# 기획자 인계: 최종 제출 버전 확정

## 결정과 변경 동결

`fix/final-qa` / PR #2를 **과제용 UI MVP의 최종 제출 버전**으로 확정한다. 이는 아래 미검증 항목을 명시한 제출이며 모든 요구사항의 검증 완료 또는 실제 매장 운영 승인을 의미하지 않는다. PR 병합은 별도 승인 대상이며 이번에 수행하지 않는다. PR #1의 당도/수량/이용방식 표시 변경은 포함하지 않는다.

이 확정 검토에서는 애플리케이션 기능·가격·정책을 변경하지 않았다. 테스트와 인계 문서만 추가했다. 이후 기능 변경은 별도 사용자 승인 없이는 하지 않는다. 보고서/발표자료는 이 문서와 고정 실행본을 기준으로 작성하고 개발 중 working 결과를 최종 수치로 사용하지 않는다.

## 정확한 버전

- 기능 코드 기준: `1f6f4044088eff2d66431ad7d7850151d3b18a20`.
- 직전 PR 제출 커밋: `e02107a28f7d5a726d6e658cd491d48da20a6b28` (코드와 실행본 동일, 증거만 추가).
- 보충 검증 코드: `abf9597` (6개), `fcfeac9` (2개). 기능 변경 없음.
- 이 문서를 포함한 인계 커밋은 `git log -1 --format=%H -- docs/FINAL-HANDOFF.md`로 확인한다. 커밋 안에 자신의 해시를 쓰는 순환 참조를 피한다.
- 실행본: [kiosk-1f6f404.html](../qa/artifacts/kiosk-1f6f404.html).
- SHA-256: `2c35762a03441f5c9e2e8219dfa74754f8ad1eaa371119994ddd372e1248a108`.
- `git diff 1f6f404 HEAD -- index.html style.css build.js js package.json package-lock.json` 결과가 비어 있음을 확인했다. `kiosk.html` 재생성본과 제출 HTML의 SHA-256도 일치한다.

## 요구사항-검증 대조

아래는 저장소 설계 요약 및 첨부 업무지시와의 대조다. 원본 설계 PDF/보고서 전체를 다시 확보한 대조라고 주장하지 않는다.

| 요구사항 | 검증 근거 | 판정/한계 |
|---|---|---|
| 먹고가기/포장 선택 | DEV standalone 시작 버튼, ST-EAT-IN 및 포장 ST-CART/결제 시나리오 | 먹고가기·포장 E2E 확인 |
| 6개 카테고리·28개 메뉴 | UT-MENU/CATEGORY, ST-MENU/CATEGORY | 코드↔화면 일치 Pass; 실매장 정보 정확성은 별도 미검증 |
| 옵션/추가금/1~10 수량/삭제 | DEV cart, UT-QUANTITY/INVALID/EDIT, ST-CART 계열 | Pass |
| 카드 및 3개 간편결제 | ST-CARD, ST-EASY-kakao/toss/naver | 가상 결제 Pass, 실제 결제 범위 밖 |
| 실패·재시도·중복 결제 | ST-FAIL-RETRY, ST-EASY-FAIL-RETRY, ST-DOUBLE-PAY, DEV PaymentModel | 카드·간편결제 실패 후 재시도 Pass |
| 주문번호 발급·재로딩 지속 | UT-NUMBER, DEV order, ST-CARD/EASY | Pass |
| 2% 버림 적립·동의·누적 | DEV rewards, UT-REWARDS, ST-CARD/CONSENT/REWARD | Pass |
| 완료 후 전화번호/장바구니 정리 | DEV controller, ST-RETURN-10S-card/easy | 보충 실제 브라우저 검증 |
| **10초 자동 복귀** | 기존 DEV fake DOM tick 10회 → 신규 ST-RETURN-10S-card/easy | 누락 보완: 실제 시계로 9초 시점 완료 화면 유지, 10초±1초 내 초기 화면, 적립·번호 보존/세션 제거 확인 |
| 완료 확인 버튼 수동 복귀 | ST-RETURN-MANUAL | 보충 실제 브라우저 검증 |
| 주문 상세 스냅샷 | UT-ORDER-SNAPSHOT/MISMATCH | 모델 단위 Pass; 직원 조회/영구 주문 이력 범위 밖 |
| 저장 손상/용량 실패 | UT-CORRUPT/STORAGE-FAIL 및 ST-STORAGE-FAIL | 실제 브라우저 저장 실패 표시·장바구니 유지까지 보충 |
| 개인정보 입력의 외부 전송 방지 | 코드 정적 검토 + ST-PHONE-NETWORK | 테스트 번호의 요청 URL/본문 미포함 관측; 모든 브라우저/외부 서비스의 보안 인증은 아님 |
| 이미지/네트워크 장애 | NEW-03 imageAudit 28건, ST-OFFLINE | 실행 당시 28/28 로드. 외부 차단 시 대체 안내·기본 글꼴·주문 Pass. 공식 사진 오프라인 제공 미해결 |
| 직접 실행 안내/제출 HTML | ST-FILE + ST-ARTIFACT | 안내 화면 및 고정 HTML 주문 완료 확인 |
| 취소 확인/옵션 수정/이전 버튼 | ST-HOME/CART-EDIT/REWARD-BACK | 승인된 P2 Pass |
| 3분 무입력 초기화·결제 중 보호 | ST-IDLE/PENDING-RESET | 가상 시계 검증. 사람의 3분 주문시간과 다른 요구사항 |

모델 단위 검증과 실제 브라우저 검증을 구분하여 보고한다. 실제 장비·사용자·승인 자료 관련 미검증은 아래 별도 목록에 유지한다.

## 실제 사용자의 3분 이내 주문 (NEW-01)

**Blocked / 미검증 유지.** 실제 첫 사용 고객을 모집하거나 관찰하지 못했다. 자동화 클릭 소요시간, 가상 시계 180초 전진, 개발자의 숙련 조작을 실제 사용자 성능 결과로 대체하지 않았다.

추후 측정 절차: 첫 사용 고객에게 표준 주문(이용 방식 선택→메뉴 1개/옵션 선택→적립 여부 선택→가상 결제 완료)을 안내하고, 첫 이용 방식 터치를 시작점, 주문번호 최초 표시를 종료점으로 기록한다. 중간 도움 제공 여부·오입력·재시도·환경을 함께 적고 180초 기준 및 기록 오차 ±1초로 평가한다. 사용자별 원본 시간을 제시하며 표본수/기기 없이 통과율을 만들지 않는다.

## 기획자에게 넘길 자료

- 테스트 설치/명령/독립성: [qa/README.md](../qa/README.md).
- 기존 확정 원본: [manifest.json](../qa/evidence/manifest.json)의 unit/system 결과 링크. 개발팀 21/21, QA 단위 64/64, 브라우저 63/63.
- 보충 원본: qa/results/system-abf9597-* 및 system-fcfeac9-* JSON. 기존 결과를 덮어쓰지 않고 별도로 보관한다. 시스템 전체 정의는 71개이며 기존 63개와 보충 8개의 누적 검증임을 명시한다. 이번에 71개 전체를 한 번에 재실행한 결과라고 쓰지 않는다.
- 설계·결함·P3 범위: [final-qa.md](final-qa.md).
- 메뉴 정보/승인 상태: [menu-audit.json](menu-audit.json).
- 화면 캡처·시연 순서·LOC·작업 기록: [qa/evidence](../qa/evidence/DEMO.md).
- 신규 패치: qa/evidence/fixes-final.patch. 과거 fix-round1.patch 복원본이 아니다.

## 미검증 및 제외 사항

실사용자 주문시간, 매장 승인 메뉴, 실제 터치 장비, 사진 사용 허가·폰트 라이선스 원본 검토, 과거 QA 원본은 미확보 상태를 유지한다. 원본 QA를 임의로 복원하지 않는다. 과거 99.3%를 최종 성과 수치로 쓰지 않는다. 가격/옵션 예시를 실제 매장 승인 데이터로 표현하지 않는다.

공식 사진의 오프라인 제공은 미완료다. 실제 결제/환불/직원 시스템/관리/적립 사용/다중 단말/백업·복구 등 상용 기능은 이번 범위에서 제외한다. 이 한계를 보고서와 발표자료에 그대로 기재하면 과제 제출본으로 인계할 수 있다.

10초 복귀 보충 관측: 완료 화면 확인 직후부터 카드 9,605ms, 간편결제 9,599ms. 화면 관측 지연을 포함한 허용 범위 9~11초 내 복귀했으며 9초 체크 시에는 아직 완료 화면이 보였다. 실제 Chromium 시계 관측이다.
