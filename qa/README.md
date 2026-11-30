# QA reproduction

## Provenance

基準: `1cdd74becce9e21e7f9ba60273af0bd0857b10a7` (`feat/easy-pay-scan`).
2026-11-29 원격 브랜치 목록에 `fix/qa-round1` 없음. 접근 가능한 작업 폴더와 사용자 로컬 파일 검색에서 원본 `qa/fix-round1.patch`, 보고서/발표자료 및 QA 결과를 확보하지 못함. GitHub 기준 트리에도 qa 디렉터리가 없음.

여기의 64 단위/63 시스템 케이스는 **이번 지시서로 새로 구성한 테스트**이며 보고서에 기록된 64/63건의 원본과 동일하다고 주장하지 않는다. `round1.json`, `round2.json`, `fix-round1.patch`는 원본 미확보로 제공하지 않는다. 원본을 받으면 별도 대조해야 한다. 새 결과 파일명은 실제 커밋 해시를 포함한다. 기존 99.3% 수치를 재사용하지 않는다.

## Execution

Node 22 이상, Python 3, macOS/Linux/Windows의 Playwright Chromium 지원 환경.

```sh
npm ci
npx playwright install chromium
npm run build
npm test
npm run qa:unit
npm run qa:system
```

의존성은 package-lock.json으로 고정된다. QA 실행기는 임시 포트 서버와 케이스마다 새 브라우저 context/localStorage를 만든다. 시스템 케이스는 각각 첫 화면부터 시작한다. ST-CART는 M01 기본옵션 1개(5800원)로 독립 초기화한다. 서비스 상태나 다른 케이스 순서에 의존하지 않는다. `cases.mjs`의 id/expected/run/bug가 케이스 명세다.

`tests/build.test.js`는 fake DOM 컨트롤러 테스트다. 이를 실제 브라우저 검증으로 집계하지 않는다. `qa/system/cases.mjs`만 Chromium 실제 DOM 검증이다. 자동 클릭 간 370ms는 350ms 중복입력 방지의 경계 밖이다. 더블탭/숫자·수량 반복 케이스는 이 대기를 생략한다.

무입력 시간 측정: 마지막 pointerdown/keydown/input/change/click부터 180초, 검사 주기 1초. Playwright 시계를 181초 전진시켜 검증한다. 실제 사람의 3분 이내 주문(NEW-01)과 별개이며, 인간 사용자 시간 측정은 미검증이다.

결과 JSON은 UTC 실행 시각, 커밋, dirty 여부, Node/OS/브라우저, expected/actual/Pass/Fail/Blocked를 기록한다. `*-working.json`은 개발 중 결과다. 최종 결과는 추적 파일 수정 없는 코드 커밋을 대상으로 실행한 파일을 사용한다. 스크린샷은 output/playwright에 생성된다. 결제/적립은 테스트 번호 01000000000만 사용한다.

## External/manual checks

NEW-01 첫 사용 고객 시간, NEW-02 매장 승인 메뉴, NEW-04 실제 단말 터치, NEW-08 사진 허가 및 폰트 라이선스 원본은 확보되지 않았다. 이 항목은 자동 테스트 Pass와 별도로 Blocked로 기록한다. 공식 사진을 다운로드/재배포하지 않는다. 외부 이미지가 실패해도 대체 문구가 나타나는 기능만 BUG-004에서 보장한다.

## 최종 인계 보충 검증

최초 시스템 63개 이후 8개를 추가하여 현재 정의는 71개다. npm run qa:system은 71개 전체를 실행한다. QA_CASES로 독립 재실행할 수 있다. 확정 시 기존 63개 결과와 보충 6개·2개 결과를 각각 보존했으며 단일 71개 실행으로 표현하지 않는다. [최종 인계 문서](../docs/FINAL-HANDOFF.md)를 우선 참조한다.

## 적립금 및 승인된 UI 통합 이후

현재 런타임은 고정 제출본 이후 승인된 확장 버전이다. 현재 개발팀 테스트 34개, QA 단위 64개, 브라우저 시스템 79개 정의를 사용한다. 최초 제출본 21/64/63 및 인계 보충 결과와 혼합해 집계하지 않는다. 새 실행 JSON의 commit/buildSha256이 버전 근거다. `tests/redemption.test.js`는 이전 잔액만 사용 가능한지 검사한다.
