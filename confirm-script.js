function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

window.onload = function() {
  const container = document.getElementById('reservation-container');
  let data = null;
  try {
    const savedData = localStorage.getItem('currentReservation');
    data = savedData ? JSON.parse(savedData) : null;
  } catch (e) {
    data = null;
  }

  if (data) {
    // 新しい形式（合計金額と時間つき）と、以前の形式（1時間あたりの料金のみ）の両方に対応
    const priceHtml = data.hours
      ? '¥' + Number(data.price).toLocaleString('ja-JP') + '<small>' + escapeHtml(data.hours) + '時間の合計</small>'
      : '¥' + escapeHtml(data.price) + '<small>1時間あたり</small>';
    container.innerHTML = `
      <article class="ticket">
        <div class="ticket-top">
          <span class="ticket-id">予約ID ${escapeHtml(data.id)}</span>
          <span class="status-badge">予約確定</span>
        </div>
        <div class="ticket-body">
          <h2 class="ticket-title">${escapeHtml(data.name)}</h2>
          <div class="info-row">
            <div class="info-label">利用日</div>
            <div class="info-value">${escapeHtml(data.date)}</div>
          </div>
          <div class="info-row">
            <div class="info-label">料金の目安</div>
            <div class="info-value info-value--price">${priceHtml}</div>
          </div>
        </div>
        <div class="ticket-cut"></div>
        <div class="ticket-foot">
          <button class="btn-cancel" type="button" onclick="clearReservation()">予約をキャンセル</button>
        </div>
      </article>
    `;
  } else {
    container.innerHTML = `<div class="empty-state"><strong>確定した予約はありません</strong>比較ページでプランを選ぶと、ここに表示されます。<br><a href="index.html">プランを比較する</a></div>`;
  }
};

function clearReservation() {
  if (confirm('予約をキャンセルしますか？')) {
    localStorage.removeItem('currentReservation');
    location.reload();
  }
}
