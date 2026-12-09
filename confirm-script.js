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
    const priceText = data.hours
      ? '¥' + Number(data.price).toLocaleString('ja-JP') + '（' + escapeHtml(data.hours) + '時間の合計）'
      : '¥' + escapeHtml(data.price) + ' / 1時間';
    container.innerHTML = `
      <div class="card">
        <div class="card-top">
          <span style="font-size: 0.8rem; color: var(--sub-text);">予約ID: ${escapeHtml(data.id)}</span>
          <span class="status-badge">予約確定</span>
        </div>
        <div class="card-title">${escapeHtml(data.name)}</div>
        <div class="info-row">
          <div class="info-label">利用日時</div>
          <div class="info-value">${escapeHtml(data.date)}</div>
        </div>
        <div class="info-row">
          <div class="info-label">料金目安</div>
          <div class="info-value" style="color: #E53935; font-weight: bold;">${priceText}</div>
        </div>
        <button class="btn-cancel" onclick="clearReservation()">予約をキャンセル</button>
      </div>
    `;
  } else {
    container.innerHTML = `<div class="empty-message">現在、確定した予約はありません。</div>`;
  }
};

function clearReservation() {
  if (confirm('予約をキャンセルしますか？')) {
    localStorage.removeItem('currentReservation');
    location.reload();
  }
}
