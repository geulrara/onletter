const keys={themes:"onletter-admin-themes",postcards:"onletter-admin-postcards",payments:"onletter-payments"};
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}};
const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
let themes=[], postcards=[];
const categoryLabel={baby:"돌잔치",party:"파티 · 모임",line:"라인 아트",calligraphy:"캘리그라피",gallery:"갤러리",wedding:"웨딩",birthday:"생일·돌잔치",gathering:"파티·모임",landscape:"가로",portrait:"세로"};
const invites=()=>read("onletter-invites",[]),orders=()=>read(keys.payments,[]);
const money=value=>`${Number(value||0).toLocaleString("ko-KR")}원`;
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function render(){const list=invites(),paid=orders();document.getElementById("stats").innerHTML=[["저장된 초대장",list.length],["활성 초대장 테마",themes.filter(x=>x.active).length],["엽서 테마",postcards.length],["결제·배송 건",paid.length]].map(x=>`<div class="stat"><span class="stat-label">${x[0]}</span><strong class="stat-value">${x[1]}</strong></div>`).join("");document.getElementById("recent-invitations").innerHTML=list.slice(0,5).map(x=>`<div class="list-item"><span><b>${esc(x.names)}</b><br><span class="notice">${esc(x.title||"초대장")} · ${esc((x.date||"").replace("T"," "))}</span></span><span class="status">${categoryLabel[x.category||"wedding"]||"초대장"}</span></div>`).join("")||'<p class="notice">아직 저장된 초대장이 없습니다.</p>';document.getElementById("shipping-summary").innerHTML=paid.slice(0,5).map(x=>`<div class="list-item"><span><b>${esc(x.name||x.names||"고객")}</b><br><span class="notice">${esc(x.carrier||"배송 정보 입력 전")} ${esc(x.tracking||"")}</span></span><span class="status">${esc(x.status||"결제 완료")}</span></div>`).join("")||'<p class="notice">배송 이력이 없습니다.</p>';renderThemes("invitation-themes",themes,"themes");renderThemes("postcard-themes",postcards,"postcards");renderPayments(paid)}
function renderThemes(id,list,key){document.getElementById(id).innerHTML=list.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td>${categoryLabel[x.category]||x.category}</td><td>${money(x.price)}</td><td>${x.sale_price == null ? "—" : money(x.sale_price)}</td><td><span class="status">${x.active?"사용 중":"숨김"}</span></td><td class="actions"><button data-edit="${key}" data-id="${x.id}">수정</button><button data-toggle="${key}" data-id="${x.id}">${x.active?"숨기기":"사용하기"}</button><button data-delete="${key}" data-id="${x.id}">삭제</button></td></tr>`).join("")}
function renderPayments(list){document.getElementById("payments").innerHTML=list.map((x,i)=>`<tr><td>${esc(x.paidAt||x.date||"-")}</td><td><b>${esc(x.name||x.names||"-")}</b></td><td>${esc(x.product||"엽서")}</td><td>${esc(x.address||"배송지 입력 전")}</td><td><input data-shipping-field="carrier" data-index="${i}" value="${esc(x.carrier||"")}" placeholder="택배사" /><input data-shipping-field="tracking" data-index="${i}" value="${esc(x.tracking||"")}" placeholder="운송장번호" /></td><td><select data-payment-status="${i}"><option ${!x.status||x.status==="결제 완료"?"selected":""}>결제 완료</option><option ${x.status==="제작 중"?"selected":""}>제작 중</option><option ${x.status==="출고 완료"?"selected":""}>출고 완료</option><option ${x.status==="배송 중"?"selected":""}>배송 중</option><option ${x.status==="배송 완료"?"selected":""}>배송 완료</option></select></td></tr>`).join("")||'<tr><td colspan="6" class="notice">결제 이력이 없습니다.</td></tr>'}
const catalogBase = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://127.0.0.1:8787" : "https://onletter-geocode.onletter.workers.dev";
async function catalogRequest(path = "", method = "GET", data) {
  const response = await fetch(catalogBase + "/api/admin/catalog" + path, { method, credentials: "include", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data) });
  if (response.status === 401 || response.status === 403) {
    sessionStorage.removeItem("onletter-admin");
    location.replace("./login.html");
    throw new Error("관리자 계정으로 다시 로그인해 주세요.");
  }
  if (!response.ok) throw new Error((await response.json()).error || "테마 요청에 실패했습니다.");
  return response.json();
}
async function refreshCatalog() {
  const rows = await catalogRequest();
  themes = rows.filter(row => row.kind === "invitation");
  postcards = rows.filter(row => row.kind === "postcard");
  render();
}
function openThemeDialog(key, item) {
  const form = document.getElementById("theme-form"), dialog = document.getElementById("theme-dialog");
  form.reset();
  const postcard = key === "postcards";
  form.elements.category.replaceChildren(...(postcard ? ["line","calligraphy","gallery"] : ["wedding","baby","party"]).map(key => new Option(categoryLabel[key], key)));
  form.querySelector("h2").textContent = item ? "테마 수정" : "테마 등록";
  document.getElementById("theme-design-fields").hidden = !item;
  if (item) {
    for (const field of ["name","category","price","sale_price","background","ink"]) form.elements.namedItem(field).value = item[field] ?? "";
  }
  const panel = document.querySelector(key === "postcards" ? "#view-postcards .panel" : "#view-invitations .panel");
  const closeEditor = () => {
    if (dialog.open) dialog.close();
    dialog.append(form);
  };
  if (item) {
    panel.prepend(form);
    form.elements.namedItem("name").focus();
  } else {
    dialog.append(form);
    dialog.showModal();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (event.submitter?.value === "cancel") return closeEditor();
    const data = Object.fromEntries(new FormData(form));
    event.submitter.disabled = true;
    try {
      await catalogRequest(item ? "/"+item.id : "", item ? "PATCH" : "POST", {...data, sale_price:data.sale_price === "" ? null : Number(data.sale_price), price:Number(data.price), kind:postcard ? "postcard" : "invitation"});
      closeEditor();
      await refreshCatalog();
    } catch (error) { alert(error.message); } finally { event.submitter.disabled = false; }
  };
}
document.getElementById("admin-nav").onclick=e=>{const button=e.target.closest("[data-view]");if(!button)return;document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x===button));document.querySelectorAll(".view").forEach(x=>x.classList.remove("active-view"));document.getElementById(`view-${button.dataset.view}`).classList.add("active-view");document.getElementById("page-title").textContent=button.textContent};
document.body.onclick = async event => {
  const button = event.target.closest("button");
  if (!button) return;
  const {go,add,toggle,id} = button.dataset;
  if (button.dataset.edit) return openThemeDialog(button.dataset.edit, [...themes,...postcards].find(item => item.id === id));
  if (go) document.querySelector('[data-view="'+go+'"]').click();
  if (add) openThemeDialog(add === "postcard" ? "postcards" : "themes");
  if (!toggle && !button.dataset.delete) return;
  if (!toggle && !confirm("이 테마를 삭제할까요?")) return;
  button.disabled = true;
  try {
    const item = [...themes,...postcards].find(row => row.id === id);
    await catalogRequest("/"+id, toggle ? "PATCH" : "DELETE", toggle ? {active:!item.active} : undefined);
    await refreshCatalog();
  } catch (error) { alert(error.message); } finally { button.disabled = false; }
};
document.body.onchange=e=>{const select=e.target.closest("[data-payment-status]");if(select){const list=orders();list[Number(select.dataset.paymentStatus)].status=select.value;write(keys.payments,list);render()}const shipping=e.target.closest("[data-shipping-field]");if(shipping){const list=orders();list[Number(shipping.dataset.index)][shipping.dataset.shippingField]=shipping.value.trim();write(keys.payments,list);render()}};render();
refreshCatalog().catch(error => {
  if (sessionStorage.getItem("onletter-admin")) alert(error.message);
});
