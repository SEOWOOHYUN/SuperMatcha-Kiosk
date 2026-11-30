import { MenuModel } from './menu.js';
import { CartModel } from './cart.js';
import { PaymentModel, payProviders } from './payment.js';
import { StampModel, editPhone } from './stamp.js';
import { OrderModel, readState } from './order.js';
import { startView, menuView, optionsView, cartView, paymentView, completeView, rewardsView, providersView, barcodeView, cardView, failureView, receiptView, replaceMarkup } from './view.js';
const menus = new MenuModel();
const cart = new CartModel();
const payment = new PaymentModel();
const storage = { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) };
const orders = new OrderModel(storage);
let order = null;
let completionTimer;
let paymentError = '';
let easyProvider = '';
let failNextPayment = false;
let lastPaymentScreen = 'card';
let receiptKind = 'number';
let failureTitle = '결제 실패';
const stamps = new StampModel();
let enrollment = null;
let redeemed = 0;
let rewards = {phone:'', consent:false, balance:null, use:false, error:''};
function clearRewards() { redeemed = 0; enrollment = null; rewards = {phone:'', consent:false, balance:null, use:false, error:''}; }
const root = document.querySelector('#kiosk');
const dialog = document.querySelector('#options');
const announcer = document.querySelector('#announcer');
let screen = 'start';
let category = menus.categories[0];
let orderType = '';
let draft = null;
let lastMenuId = '';
let lastGeneralInput = -Infinity;
let lastActivity = Date.now();
// Payment processing is exempt; completion retains its own ten-second countdown.
setInterval(() => {
  if (payment.pending) { lastActivity = Date.now(); return; }
  if (screen !== 'start' && screen !== 'complete' && Date.now() - lastActivity >= 180000) reset();
}, 1000);
for (const type of ['pointerdown', 'keydown', 'input', 'change']) {
  document.addEventListener(type, () => { lastActivity = Date.now(); }, true);
}
document.addEventListener('error', event => {
  if (event.target.matches?.('img.product-photo')) {
    const image = event.target;
    const replacement = document.createElement('span');
    replacement.className = image.className + ' image-fallback';
    replacement.textContent = image.alt + ' · 이미지 준비 중';
    replacement.setAttribute('role', 'img');
    replacement.setAttribute('aria-label', replacement.textContent);
    image.replaceWith(replacement);
  }
}, true);
function render() {
  if (screen === 'start') replaceMarkup(root, startView());
  if (screen === 'menu') replaceMarkup(root, menuView(menus, category, cart.getCount(), cart.getTotal()));
  if (screen === 'cart') replaceMarkup(root, cartView(cart, orderType));
  if (screen === 'rewards') replaceMarkup(root, rewardsView(rewards, cart.getTotal()));
  if (screen === 'payment') {
    replaceMarkup(root, paymentView(cart.getTotal() - redeemed, orderType, payment.pending, paymentError, redeemed, enrollment ? rewards.balance : null));
    root.querySelector('.home').disabled = payment.pending;
  }
  if (screen === 'easy-providers') replaceMarkup(root, providersView(cart.getTotal() - redeemed, orderType));
  if (screen === 'barcode') {
    replaceMarkup(root, barcodeView(easyProvider, cart.getTotal() - redeemed, payment.pending, paymentError));
    root.querySelector('.home').disabled = payment.pending;
  }
  if (screen === 'card') {
    replaceMarkup(root, cardView(cart.getTotal() - redeemed, payment.pending));
    root.querySelector('.home').disabled = payment.pending;
  }
  if (screen === 'failure') replaceMarkup(root, failureView(paymentError, failureTitle));
  if (screen === 'complete') replaceMarkup(root, completeView(order, orderType, 10));
  if (screen === 'receipt') replaceMarkup(root, receiptView(order, orderType, receiptKind));
}
function go(next) {
  screen = next;
  render();
  root.querySelector('h1')?.focus();
}
function startCountdown(seconds) {
  clearInterval(completionTimer);
  completionTimer = setInterval(() => {
    seconds -= 1;
    if (seconds <= 0) return reset();
    const countdown = document.querySelector('#countdown');
    if (countdown) countdown.textContent = seconds;
  }, 1000);
}
function reset() {
  clearRewards(); easyProvider = ''; failNextPayment = false;
  clearInterval(completionTimer); order = null; paymentError = '';
  cart.clear(); orderType = ''; category = menus.categories[0]; draft = null;
  if (dialog.open) dialog.close();
  go('start');
}
function renderOptions() { replaceMarkup(dialog, optionsView(draft)); }
function closeOptions() {
  dialog.close(); draft = null;
  root.querySelector(`[data-id="${lastMenuId}"]`)?.focus();
}
dialog.addEventListener('cancel', event => { event.preventDefault(); closeOptions(); });
document.addEventListener('change', event => {
  if (event.target.id === 'use-rewards' && screen === 'rewards' && rewards.consent && rewards.balance !== null) {
    rewards.use = event.target.checked; render(); return;
  }
  if (event.target.id === 'consent') {
    rewards.consent = event.target.checked;
    rewards.phone = ''; rewards.balance = null; rewards.use = false; redeemed = 0; rewards.error = ''; enrollment = null; render();
  }
});
document.addEventListener('input', event => {
  if (event.target.id === 'phone' && rewards.consent) {
    rewards.phone = event.target.value.replace(/\D/g, '').slice(0, 11);
    rewards.balance = null; rewards.use = false; redeemed = 0; rewards.error = ''; enrollment = null; render();
    const input = root.querySelector('#phone'); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  }
});
document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled || payment.pending) return;
  const { action, id, index, delta } = button.dataset;
  const repeated = ['key', 'option-quantity', 'cart-quantity'].includes(action);
  if ((!repeated && event.detail > 1) || event.timeStamp - lastGeneralInput < 350) return;
  if (!repeated && Number.isFinite(event.timeStamp)) lastGeneralInput = event.timeStamp;
  lastActivity = Date.now();
  try {
    if (action === 'home') {
      if (cart.items.length && !window.confirm('주문을 취소하고 처음으로 돌아갈까요?')) return;
      return reset();
    }
    if (action === 'finish') return reset();
    if (action === 'edit-item' && screen === 'cart') {
      const item = cart.items[Number(index)];
      if (!item) return;
      draft = {...item, selected: {...item.selected}, editIndex: Number(index)};
      renderOptions(); dialog.showModal(); return;
    }
    if (action === 'start') { orderType = button.dataset.type; return go('menu'); }
    if (action === 'category') { category = button.dataset.category; render(); return; }
    if (action === 'menu') {
      const menu = menus.get(id); lastMenuId = id;
      draft = { menu, quantity: 1, selected: Object.fromEntries(menu.options.map(o => [o.name, o.choices[0]])) };
      renderOptions(); dialog.showModal(); return;
    }
    if (action === 'option') { draft.selected[button.dataset.option] = button.dataset.value; renderOptions(); return; }
    if (action === 'option-quantity') { draft.quantity = Math.max(1, draft.quantity + Number(delta)); renderOptions(); return; }
    if (action === 'close-options') return closeOptions();
    if (action === 'add') {
      if (draft.editIndex === undefined) cart.add(draft.menu, draft.selected, draft.quantity);
      else cart.update(draft.editIndex, draft.selected, draft.quantity);
      announcer.textContent = `${draft.menu.name} ${draft.quantity}개를 담았습니다.`;
      render(); closeOptions(); return;
    }
    if (action === 'checkout' && cart.items.length) { clearRewards(); paymentError = ''; return go('rewards'); }
    if (action === 'key' && rewards.consent) {
      const key = button.dataset.key;
      rewards.phone = editPhone(rewards.phone, key);
      rewards.balance = null; rewards.use = false; redeemed = 0; rewards.error = ''; enrollment = null; render(); return;
    }
    if (action === 'lookup-rewards') {
      try { rewards.balance = stamps.lookup(readState(storage), rewards.phone, rewards.consent); rewards.error = ''; }
      catch (error) { rewards.error = error.message; }
      render(); root.querySelector('#reward-result')?.focus(); return;
    }
    if (action === 'payment-rewards-lookup' && screen === 'payment') return go('rewards');
    if (action === 'toggle-payment-rewards' && screen === 'payment' && enrollment) {
      try {
        rewards.balance = stamps.lookup(readState(storage), enrollment.phone, enrollment.consent);
        redeemed = redeemed ? 0 : Math.min(rewards.balance, cart.getTotal());
        rewards.use = redeemed > 0; paymentError = '';
      } catch (error) { redeemed = 0; rewards.use = false; paymentError = error.message; }
      return render();
    }
    if (action === 'skip-rewards') { clearRewards(); return go('payment'); }
    if (action === 'next-payment' && rewards.consent && rewards.balance !== null) {
      enrollment = {phone:rewards.phone, consent:true}; redeemed = rewards.use ? Math.min(rewards.balance, cart.getTotal()) : 0; return go('payment');
    }
    if (action === 'back-cart') { clearRewards(); return go('cart'); }
    if (action === 'back-payment') { paymentError = ''; return go('payment'); }
    if (action === 'back-providers') { paymentError = ''; return go('easy-providers'); }
    if (action === 'provider' && screen === 'easy-providers' && Object.hasOwn(payProviders, button.dataset.provider)) {
      easyProvider = button.dataset.provider; paymentError = ''; return go('barcode');
    }
    if (action === 'receipt' && screen === 'complete' && ['full', 'number'].includes(button.dataset.kind)) {
      receiptKind = button.dataset.kind;
      go('receipt'); startCountdown(10); return;
    }
    if (action === 'retry-payment' && screen === 'failure') {
      paymentError = ''; return go(lastPaymentScreen);
    }
    if (action === 'pay' && screen === 'payment' && cart.items.length) {
      failNextPayment = root.querySelector('#fail-payment').checked;
      paymentError = '';
      return go(button.dataset.method === 'easy' ? 'easy-providers' : 'card');
    }
    if (((action === 'card-pay' && screen === 'card') || (action === 'scan-pay' && screen === 'barcode') || (action === 'reward-pay' && screen === 'payment' && cart.getTotal() === redeemed)) && cart.items.length) {
      lastPaymentScreen = screen;
      const method = action === 'reward-pay' ? 'rewards' : screen === 'card' ? 'card' : 'easy';
      const fail = failNextPayment;
      failNextPayment = false;
      paymentError = '';
      let quote;
      try { quote = orders.quote(cart.getTotal(), enrollment, redeemed); }
      catch (error) { failureTitle = '적립금 확인 실패'; paymentError = error.message; return go('failure'); }
      const result = payment.pay(method, quote.paid, fail, easyProvider);
      render();
      try {
        if (!await result) {
          failureTitle = '결제 실패';
          paymentError = '결제가 승인되지 않았습니다. 카드 또는 결제 앱을 확인한 후 다시 시도해 주세요.';
          return go('failure');
        }
        order = orders.complete(cart.getTotal(), enrollment, {items:cart.items, orderType, method:method === 'easy' ? easyProvider : method}, redeemed);
        order.method = method === 'rewards' ? '적립금 결제' : method === 'card' ? '카드 결제' : payProviders[easyProvider].name;
        clearRewards();
        cart.clear();
        go('complete'); startCountdown(10);
      } catch (error) {
        failureTitle = '주문 처리 실패'; paymentError = error.message; go('failure');
      }
      return;
    }
    if (action === 'cart' && cart.items.length) return go('cart');
    if (action === 'back-menu') return go('menu');
    if (action === 'cart-quantity') { cart.setQuantity(Number(index), cart.items[index].quantity + Number(delta)); render(); }
    if (action === 'remove') { cart.remove(Number(index)); render(); }
  } catch (error) { announcer.textContent = error.message; }
});
render();
