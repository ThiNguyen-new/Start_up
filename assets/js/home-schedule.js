/*
 * Form "Lên lịch tiếp sức" ở trang chủ (layouts/_partials/usp-schedule.html).
 * Trước đây form gửi mọi cặp ngày sang /schedule-rescue/, người dùng tới bước 2 mới biết sai.
 * Giờ kiểm tra NGAY TẠI CHỖ bằng đúng hàm của trang đặt lịch (RescueCommon.validateSchedule):
 *   - deadline: từ hôm nay + (prepDays + minLeadDays) đến hôm nay + maxAdvanceDays
 *   - chọn deadline xong → lịch ngày nhận chỉ cho trước deadline minLead..maxLead ngày,
 *     và tự điền "trước 1 ngày" nếu ô nhận đang trống hoặc không còn hợp lệ
 *   - sai thì báo dưới đúng ô và không chuyển trang
 * Luật lấy từ data/survival_kit/schedule-rules.json (gắn vào form qua data-rules).
 */
(function () {
  'use strict';

  var form = document.querySelector('.js-schedule-form');
  var RC = window.RescueCommon;
  if (!form || !RC) return;

  var dInput = form.querySelector('.js-deadline');
  var rInput = form.querySelector('.js-receive');
  var dErr = form.querySelector('.js-home-error-deadline');
  var rErr = form.querySelector('.js-home-error-receive');

  var rules = {};
  try { rules = JSON.parse(form.getAttribute('data-rules') || '{}') || {}; } catch (e) { rules = {}; }
  var num = function (v, d) { return Number.isInteger(v) ? v : d; };
  var prep = num(rules.prepDays, 1);
  var minLead = num(rules.minLeadDays, 1);
  var maxLead = num(rules.maxLeadDays, 2);
  var maxAdvance = num(rules.maxAdvanceDays, 60);

  var today = RC.todayVN();
  var minDeadline = RC.addDays(today, prep + minLead);
  var maxDate = RC.addDays(today, maxAdvance);
  var minReceiveAll = RC.addDays(today, prep);

  dInput.min = minDeadline;
  dInput.max = maxDate;
  rInput.min = minReceiveAll;
  rInput.max = RC.addDays(maxDate, -minLead);
  // Có JS thì tự báo lỗi tiếng Việt dưới ô, thay bóng lỗi tiếng Anh của trình duyệt.
  // (Không có JS: novalidate không được bật, min/max/required gốc vẫn chặn.)
  form.noValidate = true;

  function later(a, b) { return a > b ? a : b; } // so sánh chuỗi YYYY-MM-DD

  function setError(input, box, msg) {
    if (!box) return;
    box.textContent = msg || '';
    if (msg) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // Khi đổi deadline: giới hạn lịch ngày nhận theo deadline và tự gợi ý "trước 1 ngày".
  function deadlineError(d) {
    if (d < minDeadline) return 'Deadline cần sau hôm nay ít nhất ' + (prep + minLead) + ' ngày để kịp chuẩn bị.';
    if (d > maxDate) return 'Chỉ đặt lịch trước tối đa ' + maxAdvance + ' ngày (khoảng 2 tháng) kể từ hôm nay.';
    return '';
  }

  function syncReceive() {
    setError(dInput, dErr, '');
    var d = dInput.value;
    var bad = d && RC.parseISODate(d) ? deadlineError(d) : '';
    if (!d || !RC.parseISODate(d) || bad) {
      // Deadline trống/sai: trả lịch ngày nhận về khoảng chung, báo lỗi ngay dưới ô deadline.
      rInput.min = minReceiveAll;
      rInput.max = RC.addDays(maxDate, -minLead);
      if (bad && document.activeElement !== dInput) setError(dInput, dErr, bad);
      return;
    }
    var lo = later(RC.addDays(d, -maxLead), minReceiveAll);
    var hi = RC.addDays(d, -minLead);
    rInput.min = lo;
    rInput.max = hi;
    var r = rInput.value;
    if (!r || r < lo || r > hi) {
      if (hi >= lo) rInput.value = hi; // nhận trước deadline 1 ngày
      setError(rInput, rErr, '');
    }
  }

  dInput.addEventListener('change', syncReceive);
  dInput.addEventListener('input', syncReceive);
  // Gõ tay từng phần ngày thì chờ rời ô mới báo lỗi deadline, tránh báo khi đang gõ dở.
  dInput.addEventListener('blur', function () {
    var d = dInput.value;
    if (d && RC.parseISODate(d)) setError(dInput, dErr, deadlineError(d));
  });
  rInput.addEventListener('input', function () { setError(rInput, rErr, ''); });

  form.addEventListener('submit', function (e) {
    var d = dInput.value;
    var r = rInput.value;
    setError(dInput, dErr, '');
    setError(rInput, rErr, '');

    var field = null;
    var msg = '';
    if (!d) {
      field = 'deadline'; msg = 'Vui lòng chọn ngày deadline.';
    } else if (deadlineError(d)) {
      field = 'deadline'; msg = deadlineError(d);
    } else if (!r) {
      field = 'receive'; msg = 'Vui lòng chọn ngày bạn muốn nhận kit.';
    } else {
      var res = RC.validateSchedule(d, r, rules, today);
      if (!res.isValid) {
        msg = res.error;
        // Lỗi về deadline (quá gần / quá xa) gắn vào ô deadline, còn lại gắn vào ô ngày nhận.
        field = /^Deadline|deadline hợp lệ/.test(msg) ? 'deadline' : 'receive';
        if (/tối đa/.test(msg) && RC.diffDays(d, today) > maxAdvance) field = 'deadline';
      }
    }

    if (field) {
      e.preventDefault();
      var input = field === 'deadline' ? dInput : rInput;
      setError(input, field === 'deadline' ? dErr : rErr, msg);
      input.focus();
    }
  });

  // Đã có sẵn giá trị (vd trình duyệt tự điền khi quay lại trang) → đồng bộ lịch ngày nhận.
  if (dInput.value) syncReceive();
})();
