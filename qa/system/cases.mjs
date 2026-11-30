import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {MenuModel} from '../../js/menu.js';
const model=new MenuModel(), all=model.categories.flatMap(c=>model.list(c));
const specs=[];
const imageAudit=[];
const add=(id,expected,run,bug='')=>specs.push({id,expected,run,bug});
const act=async(p,action,extra='')=>{await p.locator(`[data-action="${action}"]${extra}`).click();await p.waitForTimeout(370);if(action==='pay' && extra.includes('card') && await p.locator('[data-action="card-pay"]').count()){await p.locator('[data-action="card-pay"]').click();await p.waitForTimeout(370);}};
const text=(p)=>p.locator('#kiosk').innerText();
const storage=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('supermatcha_kiosk_v1')));
async function menu(p){await act(p,'start','[data-type="포장하기"]');}
async function cart(p){await menu(p);await act(p,'menu','[data-id="M01"]');await act(p,'add');await act(p,'cart');}
async function rewards(p){await cart(p);await act(p,'checkout');}
async function payment(p){await rewards(p);await act(p,'skip-rewards');}
async function enroll(p){await p.locator('#consent').check();await p.locator('#phone').fill('01000000000');await act(p,'lookup-rewards');}
async function paid(p){await p.locator('.order-number').waitFor();assert.equal((await storage(p)).lastOrderNo,1);}
for(const m of all)add(`ST-MENU-${m.id}`,'메뉴명·가격·옵션이 실제 모달에 표시',async p=>{await menu(p);await act(p,'category',`[data-category="${m.category}"]`);await act(p,'menu',`[data-id="${m.id}"]`);await p.waitForFunction(() => !document.querySelector('#options img') || document.querySelector('#options img').complete, null, {timeout:5000}).catch(()=>{});
const image=await p.locator('#options .product-photo').evaluate(el=>({loaded:el.tagName==='IMG' && el.complete && el.naturalWidth>0, fallback:el.classList.contains('image-fallback')}));
imageAudit.push({id:'NEW-03-'+m.id,url:m.image,expected:'공식 이미지 로드',actual:image,status:image.loaded?'Pass':'Fail'});
const t=await p.locator('#options').innerText();assert.ok(t.includes(m.name));assert.ok(t.includes(m.price.toLocaleString('ko-KR')));for(const o of m.options)for(const choice of o.choices)assert.ok(t.includes(choice));},'NEW-02');
for(const cat of model.categories)add(`ST-CATEGORY-${cat}`,'선택한 카테고리 카드 수 일치',async p=>{await menu(p);await act(p,'category',`[data-category="${cat}"]`);assert.equal(await p.locator('.menu-card').count(),model.list(cat).length);});
add('ST-EMPTY','초기 장바구니 버튼 비활성',async p=>{await menu(p);assert.ok(await p.locator('[data-action="cart"]').isDisabled());});
add('ST-CANCEL-OPTION','옵션 취소 시 장바구니 불변',async p=>{await menu(p);await act(p,'menu','[data-id="M01"]');await act(p,'close-options');assert.ok(await p.locator('[data-action="cart"]').isDisabled());});
add('ST-CART-ADD','M01 기본 1개 5800원',async p=>{await cart(p);assert.ok((await text(p)).includes('5,800'));assert.equal(await p.locator('.cart-item').count(),1);});
add('ST-CART-QUANTITY','M01 기본 1개에서 11개까지 증가 허용',async p=>{await cart(p);for(let i=1;i<10;i++)await p.locator('[data-action="cart-quantity"][data-delta="1"]').click();assert.equal(await p.locator('#kiosk output').innerText(),'10');assert.ok(await p.locator('#kiosk [data-delta="1"]').isEnabled());await p.locator('#kiosk [data-delta="1"]').click();assert.equal(await p.locator('#kiosk output').innerText(),'11');});
add('ST-CART-REMOVE','M01 1개 삭제 후 결제 비활성',async p=>{await cart(p);await act(p,'remove');assert.ok(await p.locator('[data-action="checkout"]').isDisabled());});
add('ST-CART-EDIT','M01 우유 변경 후 6800원',async p=>{await cart(p);await act(p,'edit-item');await act(p,'option','[data-value="오트 밀크"]');await act(p,'add');assert.ok((await text(p)).includes('6,800'));assert.equal(await p.locator('.cart-item').count(),1);});
add('ST-CART-EDIT-CANCEL','수정 취소 시 5800원 유지',async p=>{await cart(p);await act(p,'edit-item');await act(p,'option','[data-value="오트 밀크"]');await act(p,'close-options');assert.ok((await text(p)).includes('5,800'));});
add('ST-HOME-CANCEL','취소 확인 거부 시 장바구니 유지',async p=>{await cart(p);p.once('dialog',d=>d.dismiss());await act(p,'home');assert.equal(await p.locator('.cart-item').count(),1);});
add('ST-HOME-CONFIRM','취소 확인 동의 시 초기화',async p=>{await cart(p);p.once('dialog',d=>d.accept());await act(p,'home');assert.equal(await p.locator('[data-action="start"]').count(),2);});
add('ST-CONSENT-DENY','동의 전 번호 입력·조회 불가',async p=>{await rewards(p);assert.ok(await p.locator('#phone').isDisabled());assert.ok(await p.locator('[data-action="lookup-rewards"]').isDisabled());assert.equal(await storage(p),null);},'NEW-05');
add('ST-PHONE-INVALID','짧은 번호 조회 오류 및 저장 없음',async p=>{await rewards(p);await p.locator('#consent').check();await p.locator('#phone').fill('010');await act(p,'lookup-rewards');assert.ok((await p.locator('#reward-result').innerText()).includes('11자리'));assert.equal(await storage(p),null);});
add('ST-REWARD-VISIBLE','360x640에서 현재·예정 적립 전체 노출, 추가 스크롤 불필요',async p=>{await p.setViewportSize({width:360,height:640});await rewards(p);await enroll(p);const r=await p.locator('#reward-result').boundingBox();const footer=await p.locator('#kiosk .bottom-bar').boundingBox();assert.ok(r.y>=0 && r.y+r.height<=640 && r.y>=footer.y);assert.ok((await p.locator('#reward-result').innerText()).includes('116'));await p.screenshot({path:'output/playwright/reward-result.png'});},'BUG-003');
add('ST-CONSENT-REVOKE','조회 후 철회 시 번호/잔액 삭제, 저장 없음',async p=>{await rewards(p);await enroll(p);await p.locator('#consent').uncheck();assert.equal(await p.locator('#phone').inputValue(),'');assert.equal(await p.locator('.reward-balance').count(),0);assert.equal(await storage(p),null);},'NEW-05');
add('ST-REWARD-BACK','이전 이동 후 재진입 시 동의·전화번호 초기화',async p=>{await rewards(p);await enroll(p);await act(p,'back-cart');await act(p,'checkout');assert.equal(await p.locator('#phone').inputValue(),'');assert.ok(!await p.locator('#consent').isChecked());},'NEW-05');
add('ST-SKIP','적립 건너뛰기 주문 시 rewards 비어 있음',async p=>{await payment(p);await act(p,'pay','[data-method="card"]');await paid(p);assert.deepEqual((await storage(p)).rewards,{});});
add('ST-CARD','카드 승인 후 번호 발급 및 116원 적립',async p=>{await rewards(p);await enroll(p);await act(p,'next-payment');await act(p,'pay','[data-method="card"]');await paid(p);assert.equal((await storage(p)).rewards['01000000000'],116);await p.screenshot({path:'output/playwright/payment-complete.png'});},'BUG-001');
add('ST-FAIL-RETRY','실패 시 주문 저장 없음, 재시도 1회 발급',async p=>{await payment(p);await p.locator('#fail-payment').check();await act(p,'pay','[data-method="card"]');await p.getByText('결제가 승인되지 않았습니다.',{exact:false}).waitFor();assert.equal(await storage(p),null);await act(p,'retry-payment');await act(p,'card-pay');await paid(p);});
for(const provider of ['kakao','toss','naver'])add(`ST-EASY-${provider}`,'제공사 선택 후 스캔 성공 주문번호 1 발급',async p=>{await payment(p);await act(p,'pay','[data-method="easy"]');await act(p,'provider',`[data-provider="${provider}"]`);await act(p,'scan-pay');await paid(p);});
add('ST-DOUBLE-PAY','카드 삽입 확인 더블탭해도 1회 발급',async p=>{await payment(p);await p.locator('[data-method="card"]').click();await p.waitForTimeout(370);await p.locator('[data-action="card-pay"]').dblclick();await paid(p);},'BUG-002');
add('ST-DOUBLE-TRANSITION','더블탭 두 번째 이벤트가 새 화면 메뉴를 열지 않음',async p=>{await p.locator('[data-action="start"]').first().click();await p.locator('[data-id="M01"]').dispatchEvent('click',{detail:2});assert.ok(!await p.locator('#options').isVisible());},'BUG-002');
add('ST-REPEAT-QUANTITY','수량 빠른 반복 입력 1→4 허용',async p=>{await cart(p);for(let i=0;i<3;i++)await p.locator('#kiosk [data-delta="1"]').click();assert.equal(await p.locator('#kiosk output').innerText(),'4');},'BUG-002');
add('ST-REPEAT-KEYPAD','숫자 빠른 반복 입력 허용',async p=>{await rewards(p);await p.locator('#consent').check();await p.locator('[data-key="010"]').click();for(let i=0;i<8;i++)await p.locator('[data-key="0"]').click();assert.equal((await p.locator('#phone').inputValue()).replaceAll('-',''),'01000000000');},'BUG-002');
add('ST-IDLE','마지막 입력부터 180초(1초 검사 오차) 후 전화번호·주문 초기화',async p=>{await rewards(p);await enroll(p);await p.clock.fastForward(181000);assert.equal(await p.locator('[data-action="start"]').count(),2);assert.equal(await storage(p),null);},'NEW-05');
add('ST-PENDING-RESET','결제 진행 중 home 비활성 및 181초 경과에도 완료 보장',async p=>{await payment(p);await p.locator('[data-method="card"]').click();await p.waitForTimeout(370);await p.locator('[data-action="card-pay"]').click();assert.ok(await p.locator('.home').isDisabled());await p.clock.fastForward(181000);await p.waitForTimeout(30);assert.equal((await storage(p)).lastOrderNo,1);});
add('ST-OFFLINE','외부 이미지·폰트 차단 상태 메뉴/옵션/가상주문 가능',async p=>{await cart(p);await p.locator('#kiosk .image-fallback').first().waitFor();await act(p,'checkout');await act(p,'skip-rewards');await act(p,'pay','[data-method="card"]');await paid(p);},'BUG-004');
add('ST-FILE','index.html 직접 실행 안내 표시',async p=>{await p.goto(pathToFileURL(resolve('index.html')).href);assert.ok((await text(p)).includes('실행 방법 안내'));},'BUG-005');
add('ST-PRIVACY','결제 후 저장소에 번호/적립만, 결제 민감정보 없음',async p=>{await payment(p);await act(p,'pay','[data-method="card"]');await paid(p);assert.deepEqual(Object.keys(await storage(p)).sort(),['lastOrderNo','rewards']);},'NEW-06');

// Handoff verification only: application source and frozen HTML remain unchanged.
for (const method of ['card','easy']) add(`ST-RETURN-10S-${method}`, '완료 후 9초에는 주문번호 유지, 10초±1초에 초기화; 적립/번호는 보존', async p => {
  await rewards(p); await enroll(p); await act(p,'next-payment');
  await act(p,'pay',`[data-method="${method}"]`);
  if(method==='easy'){await act(p,'provider','[data-provider="kakao"]');await act(p,'scan-pay');}
  await paid(p);
  const started=performance.now(), before=await storage(p);
  await p.waitForTimeout(9000);
  assert.ok(await p.locator('.order-number').isVisible());
  await p.locator('[data-action="start"]').first().waitFor({timeout:2200});
  const elapsed=performance.now()-started;
  assert.ok(elapsed>=9000 && elapsed<=11000, `Observed ${elapsed}ms`);
  assert.deepEqual(await storage(p),before);
  await menu(p);assert.ok(await p.locator('[data-action="cart"]').isDisabled());
  await act(p,'menu','[data-id="M01"]');await act(p,'add');await act(p,'cart');await act(p,'checkout');
  assert.equal(await p.locator('#phone').inputValue(),'');assert.ok(!await p.locator('#consent').isChecked());
  return {elapsedMs:Math.round(elapsed),timer:'real browser clock',storagePreserved:true,sessionCleared:true};
});
add('ST-RETURN-MANUAL','완료 확인 버튼 즉시 첫 화면 복귀',async p=>{await payment(p);await act(p,'pay','[data-method="card"]');await paid(p);await act(p,'receipt','[data-kind="number"]');await act(p,'finish');assert.equal(await p.locator('[data-action="start"]').count(),2);});
add('ST-ARTIFACT','고정 제출 HTML에서 주문 완료 가능',async p=>{await p.goto(new URL('qa/artifacts/kiosk-1f6f404.html',p.url()).href);await payment(p);await act(p,'pay','[data-method="card"]');await paid(p);});
add('ST-STORAGE-FAIL','브라우저 저장 실패 시 성공 화면/주문번호 없음, 재시도용 주문 유지',async p=>{
  await p.addInitScript(()=>{Storage.prototype.setItem=function(){throw new DOMException('QA quota','QuotaExceededError');};});
  await p.reload();await payment(p);await act(p,'pay','[data-method="card"]');
  await p.getByText('주문을 저장하지 못했습니다.',{exact:false}).waitFor();
  assert.equal(await p.locator('.order-number').count(),0);assert.equal(await storage(p),null);
  await act(p,'back-payment');await act(p,'back-cart');assert.equal(await p.locator('.cart-item').count(),1);
});
add('ST-PHONE-NETWORK','동의·적립 후 요청 URL/본문에 테스트 전화번호 없음',async p=>{
  const requests=[];p.on('request',r=>requests.push(r.url()+' '+(r.postData()||'')));
  await rewards(p);await enroll(p);await act(p,'next-payment');await act(p,'pay','[data-method="card"]');await paid(p);
  assert.ok(requests.every(r=>!r.includes('01000000000')&&!r.includes('010-0000-0000')));
  return {observedRequests:requests.length,phoneInRequests:false};
},'NEW-05');
add('ST-EAT-IN','먹고가기 주문 완료; 장바구니·완료에는 이용방식 표시 생략',async p=>{
 await act(p,'start','[data-type="먹고 가기"]');await act(p,'menu','[data-id="M01"]');await act(p,'add');await act(p,'cart');
 assert.ok(!(await text(p)).includes('먹고 가기'));await act(p,'checkout');await act(p,'skip-rewards');assert.ok((await text(p)).includes('먹고 가기'));
 await act(p,'pay','[data-method="card"]');await paid(p);assert.ok(!(await text(p)).includes('먹고 가기'));
});
add('ST-EASY-FAIL-RETRY','간편결제 실패 후 저장 없음, 스캔 재시도에서 1회 주문 발급',async p=>{
 await payment(p);await p.locator('#fail-payment').check();await act(p,'pay','[data-method="easy"]');await act(p,'provider','[data-provider="toss"]');await act(p,'scan-pay');
 await p.getByText('결제가 승인되지 않았습니다.',{exact:false}).waitFor();assert.equal(await storage(p),null);await act(p,'retry-payment');await act(p,'scan-pay');await paid(p);
});
async function seed(p,balance){await p.evaluate(value=>localStorage.setItem('supermatcha_kiosk_v1',JSON.stringify({lastOrderNo:0,rewards:{'01000000000':value}})),balance);}
async function useBalance(p,balance){await seed(p,balance);await rewards(p);await enroll(p);await p.locator('#use-rewards').check();}
add('ST-REDEEM-ZERO','현재 잔액 0원일 때 이번 적립 116원을 사용할 수 없음',async p=>{await seed(p,0);await rewards(p);await enroll(p);assert.ok(await p.locator('#use-rewards').isDisabled());assert.ok((await p.locator('#reward-result').innerText()).includes('116'));});
for(const method of ['card','easy'])add(`ST-REDEEM-PARTIAL-${method}`,'기존 1000원 사용, 4800원 결제, 96원 적립',async p=>{await useBalance(p,1000);await act(p,'next-payment');assert.ok((await text(p)).includes('4,800'));await act(p,'pay',`[data-method="${method}"]`);if(method==='easy'){await act(p,'provider','[data-provider="naver"]');await act(p,'scan-pay');}await paid(p);assert.equal((await storage(p)).rewards['01000000000'],96);await act(p,'receipt','[data-kind="full"]');assert.ok((await text(p)).includes('1,000'));assert.ok((await text(p)).includes('4,800'));});
add('ST-REDEEM-FULL','기존 6000원에서 5800원 사용, 카드 없이 잔액 200원',async p=>{await useBalance(p,6000);await p.screenshot({path:'output/playwright/redemption-choice.png'});await act(p,'next-payment');assert.equal(await p.locator('[data-action="pay"]').count(),0);await p.locator('[data-action="reward-pay"]').dblclick();await paid(p);assert.equal((await storage(p)).rewards['01000000000'],200);});
add('ST-REDEEM-FAIL','실패 시 기존1000원 유지, 재시도 성공 때만 차감',async p=>{await useBalance(p,1000);await act(p,'next-payment');await p.locator('#fail-payment').check();await act(p,'pay','[data-method="card"]');await p.getByRole('heading',{name:'결제 실패',exact:true}).waitFor();assert.equal((await storage(p)).rewards['01000000000'],1000);assert.equal((await storage(p)).lastOrderNo,0);await act(p,'retry-payment');await act(p,'card-pay');await paid(p);assert.equal((await storage(p)).rewards['01000000000'],96);});
add('ST-REDEEM-CANCEL','이전 이동/번호 변경 시 사용 선택 해제 및 잔액 유지',async p=>{await useBalance(p,1000);await p.locator('#phone').fill('01011111111');assert.equal(await p.locator('#use-rewards').count(),0);await act(p,'back-cart');await act(p,'checkout');assert.equal(await p.locator('#phone').inputValue(),'');assert.equal((await storage(p)).rewards['01000000000'],1000);});
add('ST-REDEEM-STALE','조회 후 기존잔액 감소 시 결제 시작 전 차단',async p=>{await useBalance(p,1000);await act(p,'next-payment');await seed(p,0);await act(p,'pay','[data-method="card"]');await p.getByRole('heading',{name:'적립금 확인 실패'}).waitFor();assert.equal((await storage(p)).lastOrderNo,0);});
add('ST-REDEEM-STORAGE','저장 실패 시 잔액/번호 유지',async p=>{await useBalance(p,1000);await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('QA quota');};});await act(p,'next-payment');await act(p,'pay','[data-method="card"]');await p.getByRole('heading',{name:'주문 처리 실패'}).waitFor();assert.equal((await storage(p)).rewards['01000000000'],1000);assert.equal((await storage(p)).lastOrderNo,0);});
add('ST-PAYMENT-REWARDS-LOOKUP','적립 건너뛰어도 결제에서 조회 후 사용 가능',async p=>{await seed(p,1000);await payment(p);await p.locator('[data-action="payment-rewards-lookup"]').waitFor();await act(p,'payment-rewards-lookup');await enroll(p);await act(p,'next-payment');await act(p,'toggle-payment-rewards');assert.ok((await text(p)).includes('4,800'));await p.screenshot({path:'output/playwright/payment-rewards-option.png'});await act(p,'pay','[data-method="card"]');await paid(p);assert.equal((await storage(p)).rewards['01000000000'],96);});
add('ST-PAYMENT-REWARDS-TOGGLE','결제에서 전액 적용/해제/재적용 가능',async p=>{await seed(p,6000);await rewards(p);await enroll(p);await act(p,'next-payment');await act(p,'toggle-payment-rewards');assert.equal(await p.locator('[data-action="reward-pay"]').count(),1);await act(p,'toggle-payment-rewards');assert.equal(await p.locator('[data-action="reward-pay"]').count(),0);assert.ok((await text(p)).includes('5,800'));await act(p,'toggle-payment-rewards');await act(p,'reward-pay');await paid(p);assert.equal((await storage(p)).rewards['01000000000'],200);});
add('ST-PAYMENT-REWARDS-ZERO','기존0원일 때 결제에서 이번 적립 사용 불가',async p=>{await seed(p,0);await rewards(p);await enroll(p);await act(p,'next-payment');assert.ok(await p.locator('[data-action="toggle-payment-rewards"]').isDisabled());assert.ok((await text(p)).includes('다음 주문부터'));});
add('ST-OPTION-PRICES','두유500/오트1000/샷500 표시 및 조합 가격',async p=>{await menu(p);await act(p,'category','[data-category="COFFEE"]');await act(p,'menu','[data-id="C02"]');assert.ok((await p.locator('#options').innerText()).includes('+1,000'));await act(p,'option','[data-value="두유"]');await act(p,'option','[data-value="샷 추가"]');assert.ok((await p.locator('#options .total').innerText()).includes('6,000'));await act(p,'option','[data-value="오트 밀크"]');assert.ok((await p.locator('#options .total').innerText()).includes('6,500'));await p.screenshot({path:'output/playwright/menu-option-prices.png'});await act(p,'add');await act(p,'cart');assert.ok((await text(p)).includes('6,500'));await act(p,'checkout');await act(p,'skip-rewards');assert.ok((await text(p)).includes('6,500'));await act(p,'pay','[data-method="card"]');await paid(p);await act(p,'receipt','[data-kind="full"]');assert.ok((await text(p)).includes('6,500'));assert.ok((await text(p)).includes('샷 추가'));});
add('ST-OPTION-EDIT-SHOT','우유/샷 수정 및 수량2개 금액 갱신',async p=>{await menu(p);await act(p,'category','[data-category="COFFEE"]');await act(p,'menu','[data-id="C02"]');await act(p,'add');await act(p,'cart');await act(p,'edit-item');await act(p,'option','[data-value="두유"]');await act(p,'option','[data-value="샷 추가"]');await p.locator('#options [data-delta="1"]').click();await act(p,'add');assert.ok((await text(p)).includes('12,000'));});
add('ST-SHOT-COFFEE-ONLY','말차·보리 샷 없음, 커피 샷 추가 유지',async p=>{await menu(p);for(const [category,id] of [['SUPER MATCHA','M01'],['SUPER BORI','B01'],['COFFEE','C01']]){await act(p,'category',`[data-category="${category}"]`);await act(p,'menu',`[data-id="${id}"]`);assert.equal(await p.locator('#options [data-value="샷 추가"]').count(),category==='COFFEE'?1:0);await act(p,'add');}});
add('ST-SWEETNESS-FOUR','30/50/70/100 당도 선택 및 장바구니 유지',async p=>{await menu(p);await act(p,'menu','[data-id="M01"]');assert.equal(await p.locator('[data-option="당도"][data-value="30%"]').getAttribute('aria-pressed'),'true');for(const value of ['50%','70%','100%','30%']){await act(p,'option',`[data-option="당도"][data-value="${value}"]`);assert.equal(await p.locator(`[data-option="당도"][data-value="${value}"]`).getAttribute('aria-pressed'),'true');}await act(p,'add');await act(p,'cart');assert.ok((await text(p)).includes('30%'));assert.ok((await text(p)).includes('5,800'));});
add('ST-SCAN-BUTTON-LABEL','바코드 버튼의 정확한 문구는 스캔 완료',async p=>{await payment(p);await act(p,'pay','[data-method="easy"]');await act(p,'provider','[data-provider="kakao"]');assert.equal(await p.locator('[data-action="scan-pay"]').innerText(),'스캔 완료');assert.ok(!(await text(p)).includes('스캔 완료 체험'));});
assert.equal(specs.length,87);

export async function run(result){
 mkdirSync('output/playwright',{recursive:true});
 const server=createServer((req,res)=>{try{const p=resolve('.'+decodeURIComponent(new URL(req.url,'http://local').pathname));if(!p.startsWith(process.cwd()+'/'))throw Error();res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[extname(p)]||'application/octet-stream');res.end(readFileSync(p));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/index.html`;
 let browser;
 try{browser=await chromium.launch();result.environment.browser=browser.version();
 for(const c of specs.filter(c=>!process.env.QA_CASES || process.env.QA_CASES.split(',').includes(c.id))){const context=await browser.newContext({viewport:{width:540,height:960}});const p=await context.newPage();p.setDefaultTimeout(6000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{if(c.id==='ST-OFFLINE')await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());if(['ST-IDLE','ST-PENDING-RESET'].includes(c.id))await p.clock.install();await p.goto(url,{waitUntil:'domcontentloaded'});const observation=await c.run(p);assert.deepEqual(errors,[]);result.cases.push({id:c.id,bug:c.bug,expected:c.expected,actual:observation||'Assertions satisfied in Chromium',status:'Pass'});}catch(e){await p.screenshot({path:`output/playwright/${c.id.replace(/[^\w-]/g,'_')}.png`}).catch(()=>{});result.cases.push({id:c.id,bug:c.bug,expected:c.expected,actual:e.stack,status:'Fail'});}finally{await context.close();}
 console.log(c.id,result.cases.at(-1).status);
 }
 }finally{result.imageAudit=imageAudit;await browser?.close();await new Promise(r=>server.close(r));}
}
