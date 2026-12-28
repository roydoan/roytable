/* global process, fetch, console */
/**
 * Idempotent seeder for RoyTable's showcase Vietnamese multi-view sample base:
 *   "Dự án Mẫu — Quản lý Công việc"
 *
 * Safe to run multiple times: if a base with this exact title already exists
 * in the target workspace, it exits cleanly without duplicating anything.
 *
 * Usage:
 *   node scripts/seed-sample-base.mjs
 */

const API_BASE = (process.env.ROYTABLE_API_BASE || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const SAMPLE_BASE_TITLE = 'Dự án Mẫu — Quản lý Công việc';
const TABLE_TITLE = 'Kế hoạch triển khai';

async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${opts.method || 'GET'} ${path}: ${text.slice(0, 400)}`);
  }
  return data;
}

function isoDateOffset(daysFromToday) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

async function main() {
  // 1. Discover active workspace
  const workspaces = await api('/api/v1/workspaces');
  const wsList = Array.isArray(workspaces) ? workspaces : workspaces?.workspaces || workspaces?.items || [];
  if (wsList.length === 0) {
    throw new Error('No workspace found on RoyTable API.');
  }
  const ws = wsList.find((w) => w.id === 'ws_lwgfmy5s') || wsList[0];
  console.log(`Target workspace: ${ws.title} (${ws.id})`);

  // 2. Check idempotency
  const existingBases = await api(`/api/v1/workspaces/${ws.id}/bases`);
  const found = (Array.isArray(existingBases) ? existingBases : []).find(
    (b) => b.title === SAMPLE_BASE_TITLE && !b.deleted_at,
  );
  if (found) {
    console.log(`Sample base "${SAMPLE_BASE_TITLE}" already exists (${found.id}). Skipping.`);
    return;
  }

  // 3. Create Base
  const base = await api(`/api/v1/workspaces/${ws.id}/bases`, {
    method: 'POST',
    body: JSON.stringify({
      title: SAMPLE_BASE_TITLE,
      color: '#166EE1',
      icon: 'briefcase',
    }),
  });
  console.log(`Created base: ${base.title} (${base.id})`);

  // 4. Create Table "Kế hoạch triển khai"
  const table = await api(`/api/v1/bases/${base.id}/tables`, {
    method: 'POST',
    body: JSON.stringify({ title: TABLE_TITLE }),
  });
  const tid = table.id;
  console.log(`Created table: ${TABLE_TITLE} (${tid})`);

  // Inspect initial default fields & views
  const initialFields = await api(`/api/v1/tables/${tid}/fields`);
  const initialViews = await api(`/api/v1/tables/${tid}/views`);
  const primaryField = initialFields.find((f) => f.is_display_value) || initialFields.find((f) => f.uidt === 'SingleLineText');
  if (primaryField && primaryField.title !== 'Tên công việc') {
    await api(`/api/v1/fields/${primaryField.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Tên công việc' }),
    });
  }

  // 5. Add rich Vietnamese field types
  const fieldDefs = [
    {
      title: 'Trạng thái',
      uidt: 'SingleSelect',
      options_json: {
        options: [
          { id: 'opt_todo', title: 'Cần làm', color: '#FFDCE5' },
          { id: 'opt_prog', title: 'Đang thực hiện', color: '#FFEAB6' },
          { id: 'opt_rev', title: 'Chờ duyệt', color: '#D0E6FF' },
          { id: 'opt_done', title: 'Hoàn thành', color: '#D1F7C4' },
        ],
      },
    },
    {
      title: 'Độ ưu tiên',
      uidt: 'SingleSelect',
      options_json: {
        options: [
          { id: 'pri_high', title: 'Cao', color: '#FFDCE5' },
          { id: 'pri_med', title: 'Trung bình', color: '#FFEAB6' },
          { id: 'pri_low', title: 'Thấp', color: '#E2E8F0' },
        ],
      },
    },
    {
      title: 'Phụ trách',
      uidt: 'SingleSelect',
      options_json: {
        options: [
          { id: 'u_minh', title: 'Nguyễn Minh Anh', color: '#E0E7FF' },
          { id: 'u_hoa', title: 'Trần Thu Hà', color: '#FCE7F3' },
          { id: 'u_tuan', title: 'Lê Quốc Tuấn', color: '#DCFCE7' },
          { id: 'u_linh', title: 'Phạm Khánh Linh', color: '#FEF3C7' },
          { id: 'u_nam', title: 'Hoàng Hải Nam', color: '#E0F2FE' },
        ],
      },
    },
    {
      title: 'Hạng mục',
      uidt: 'MultiSelect',
      options_json: {
        options: [
          { id: 'cat_mkt', title: 'Marketing', color: '#FCE7F3' },
          { id: 'cat_ops', title: 'Vận hành', color: '#DCFCE7' },
          { id: 'cat_des', title: 'Thiết kế', color: '#EDE9FE' },
          { id: 'cat_eng', title: 'Kỹ thuật', color: '#DBEAFE' },
          { id: 'cat_sal', title: 'Kinh doanh', color: '#FEF3C7' },
        ],
      },
    },
    { title: 'Ngày bắt đầu', uidt: 'Date', options_json: { date_format: 'DD/MM/YYYY' } },
    { title: 'Hạn chót', uidt: 'Date', options_json: { date_format: 'DD/MM/YYYY' } },
    {
      title: 'Ngân sách (VNĐ)',
      uidt: 'Currency',
      options_json: { currency_symbol: '₫', precision: 0, thousands_separator: true },
    },
    { title: 'Đã nghiệm thu', uidt: 'Checkbox' },
    { title: 'Tài liệu tham khảo', uidt: 'URL' },
    { title: 'Ghi chú', uidt: 'LongText' },
  ];

  const fieldByTitle = {};
  for (const def of fieldDefs) {
    const f = await api(`/api/v1/tables/${tid}/fields`, {
      method: 'POST',
      body: JSON.stringify(def),
    });
    fieldByTitle[def.title] = f;
  }

  // 6. Seed 14 cohesive Vietnamese records spanning current month + next 3 weeks
  const records = [
    {
      'Tên công việc': 'Ra mắt chiến dịch Tết & Landing Page sản phẩm',
      'Trạng thái': 'Đang thực hiện',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Nguyễn Minh Anh',
      'Hạng mục': ['Marketing', 'Thiết kế'],
      'Ngày bắt đầu': isoDateOffset(-3),
      'Hạn chót': isoDateOffset(5),
      'Ngân sách (VNĐ)': 45000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://www.notion.so/roytable-campaign-brief',
      'Ghi chú': 'Phối hợp đội thiết kế hoàn thiện banner chủ đạo và tối ưu tốc độ tải trang trên di động.',
    },
    {
      'Tên công việc': 'Thiết kế bộ nhận diện thương hiệu mới (v2)',
      'Trạng thái': 'Hoàn thành',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Trần Thu Hà',
      'Hạng mục': ['Thiết kế'],
      'Ngày bắt đầu': isoDateOffset(-14),
      'Hạn chót': isoDateOffset(-4),
      'Ngân sách (VNĐ)': 28000000,
      'Đã nghiệm thu': true,
      'Tài liệu tham khảo': 'https://www.figma.com/community',
      'Ghi chú': 'Đã bàn giao file gốc logo, bảng màu Light/Dark Mode và bộ icon chuẩn hóa.',
    },
    {
      'Tên công việc': 'Nâng cấp quy trình chốt đơn Zalo OA & CSKH',
      'Trạng thái': 'Đang thực hiện',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Hoàng Hải Nam',
      'Hạng mục': ['Vận hành', 'Kinh doanh'],
      'Ngày bắt đầu': isoDateOffset(-2),
      'Hạn chót': isoDateOffset(7),
      'Ngân sách (VNĐ)': 15000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://oa.zalo.me/home',
      'Ghi chú': 'Tự động hóa phản hồi tin nhắn ngoài giờ và đồng bộ đơn mới về bảng quản trị.',
    },
    {
      'Tên công việc': 'Xây dựng trang giới thiệu tính năng mới',
      'Trạng thái': 'Chờ duyệt',
      'Độ ưu tiên': 'Trung bình',
      'Phụ trách': 'Lê Quốc Tuấn',
      'Hạng mục': ['Kỹ thuật', 'Thiết kế'],
      'Ngày bắt đầu': isoDateOffset(-6),
      'Hạn chót': isoDateOffset(2),
      'Ngân sách (VNĐ)': 18000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://roytable.local/docs/release-notes',
      'Ghi chú': 'Chờ ban giám đốc duyệt nội dung phần so sánh gói dịch vụ và video demo.',
    },
    {
      'Tên công việc': 'Tuyển dụng & Onboarding 2 nhân viên Kinh doanh',
      'Trạng thái': 'Cần làm',
      'Độ ưu tiên': 'Trung bình',
      'Phụ trách': 'Phạm Khánh Linh',
      'Hạng mục': ['Vận hành', 'Kinh doanh'],
      'Ngày bắt đầu': isoDateOffset(2),
      'Hạn chót': isoDateOffset(14),
      'Ngân sách (VNĐ)': 12000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://www.linkedin.com/jobs',
      'Ghi chú': 'Chuẩn bị tài liệu hướng dẫn hội nhập và lộ trình đào tạo 30 ngày đầu.',
    },
    {
      'Tên công việc': 'Tối ưu chiến dịch quảng cáo Facebook & TikTok',
      'Trạng thái': 'Đang thực hiện',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Nguyễn Minh Anh',
      'Hạng mục': ['Marketing'],
      'Ngày bắt đầu': isoDateOffset(-1),
      'Hạn chót': isoDateOffset(9),
      'Ngân sách (VNĐ)': 60000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://business.facebook.com',
      'Ghi chú': 'Theo dõi CPA hàng ngày, ưu tiên nhóm nội dung video ngắn có tỷ lệ giữ chân > 40%.',
    },
    {
      'Tên công việc': 'Chuẩn hóa quy trình sao lưu dữ liệu nội bộ',
      'Trạng thái': 'Hoàn thành',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Lê Quốc Tuấn',
      'Hạng mục': ['Kỹ thuật', 'Vận hành'],
      'Ngày bắt đầu': isoDateOffset(-10),
      'Hạn chót': isoDateOffset(-2),
      'Ngân sách (VNĐ)': 5000000,
      'Đã nghiệm thu': true,
      'Tài liệu tham khảo': 'https://www.postgresql.org/docs/',
      'Ghi chú': 'Đã chuyển sang chạy PostgreSQL 16 native không cần Docker và lưu trữ ổ cứng cục bộ.',
    },
    {
      'Tên công việc': 'Quay dựng bộ 5 video hướng dẫn sử dụng',
      'Trạng thái': 'Chờ duyệt',
      'Độ ưu tiên': 'Trung bình',
      'Phụ trách': 'Trần Thu Hà',
      'Hạng mục': ['Marketing', 'Thiết kế'],
      'Ngày bắt đầu': isoDateOffset(-5),
      'Hạn chót': isoDateOffset(4),
      'Ngân sách (VNĐ)': 22000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://www.youtube.com',
      'Ghi chú': 'Hoàn thiện bản dựng thô 5 tập; đang rà soát phụ đề tiếng Việt.',
    },
    {
      'Tên công việc': 'Rà soát hợp đồng đối tác cung ứng quý I',
      'Trạng thái': 'Cần làm',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Hoàng Hải Nam',
      'Hạng mục': ['Vận hành', 'Kinh doanh'],
      'Ngày bắt đầu': isoDateOffset(4),
      'Hạn chót': isoDateOffset(12),
      'Ngân sách (VNĐ)': 8000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://drive.google.com',
      'Ghi chú': 'Kiểm tra lại điều khoản chiết khấu theo sản lượng và SLA giao hàng.',
    },
    {
      'Tên công việc': 'Tích hợp báo cáo KPI tự động cho quản lý',
      'Trạng thái': 'Cần làm',
      'Độ ưu tiên': 'Trung bình',
      'Phụ trách': 'Lê Quốc Tuấn',
      'Hạng mục': ['Kỹ thuật', 'Vận hành'],
      'Ngày bắt đầu': isoDateOffset(6),
      'Hạn chót': isoDateOffset(16),
      'Ngân sách (VNĐ)': 16000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://echarts.apache.org/en/index.html',
      'Ghi chú': 'Tổng hợp doanh thu, tỷ lệ hoàn thành công việc và tiến độ ngân sách theo tuần.',
    },
    {
      'Tên công việc': 'Tổ chức buổi Workshop khách hàng thân thiết',
      'Trạng thái': 'Cần làm',
      'Độ ưu tiên': 'Thấp',
      'Phụ trách': 'Phạm Khánh Linh',
      'Hạng mục': ['Marketing', 'Kinh doanh'],
      'Ngày bắt đầu': isoDateOffset(10),
      'Hạn chót': isoDateOffset(20),
      'Ngân sách (VNĐ)': 35000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://maps.google.com',
      'Ghi chú': 'Dự kiến 40 khách mời trực tiếp tại TP.HCM kèm quà tặng tri ân.',
    },
    {
      'Tên công việc': 'Kiểm kê kho ấn phẩm & tài liệu bán hàng',
      'Trạng thái': 'Hoàn thành',
      'Độ ưu tiên': 'Thấp',
      'Phụ trách': 'Phạm Khánh Linh',
      'Hạng mục': ['Vận hành'],
      'Ngày bắt đầu': isoDateOffset(-9),
      'Hạn chót': isoDateOffset(-3),
      'Ngân sách (VNĐ)': 3500000,
      'Đã nghiệm thu': true,
      'Tài liệu tham khảo': 'https://sheets.google.com',
      'Ghi chú': 'Đã cập nhật tồn kho catalogue, standee và card visit mới nhất.',
    },
    {
      'Tên công việc': 'Viết chuỗi 8 bài blog tối ưu SEO ngành ERP',
      'Trạng thái': 'Đang thực hiện',
      'Độ ưu tiên': 'Trung bình',
      'Phụ trách': 'Nguyễn Minh Anh',
      'Hạng mục': ['Marketing'],
      'Ngày bắt đầu': isoDateOffset(-4),
      'Hạn chót': isoDateOffset(11),
      'Ngân sách (VNĐ)': 14000000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://developers.google.com/search/docs',
      'Ghi chú': 'Đã hoàn thành 3/8 bài đầu tiên; tập trung từ khóa quản lý công việc nội bộ.',
    },
    {
      'Tên công việc': 'Đào tạo đội CSKH sử dụng Giao diện RoyTable',
      'Trạng thái': 'Chờ duyệt',
      'Độ ưu tiên': 'Cao',
      'Phụ trách': 'Hoàng Hải Nam',
      'Hạng mục': ['Vận hành', 'Kỹ thuật'],
      'Ngày bắt đầu': isoDateOffset(1),
      'Hạn chót': isoDateOffset(8),
      'Ngân sách (VNĐ)': 7500000,
      'Đã nghiệm thu': false,
      'Tài liệu tham khảo': 'https://roytable.local/guide',
      'Ghi chú': 'Thực hành thao tác lọc, tìm kiếm Ctrl+F, cập nhật trạng thái trên Kanban và Biểu mẫu.',
    },
  ];

  for (const rec of records) {
    await api(`/api/v3/data/${base.id}/${tid}/records`, {
      method: 'POST',
      body: JSON.stringify(rec),
    });
  }
  console.log(`Seeded ${records.length} Vietnamese records.`);

  // 7. Configure 8 distinct views on "Kế hoạch triển khai"
  const statusFieldId = fieldByTitle['Trạng thái']?.id;
  const startFieldId = fieldByTitle['Ngày bắt đầu']?.id;
  const dueFieldId = fieldByTitle['Hạn chót']?.id;

  // Rename default grid view -> "Tổng quan (Lưới)" and group by Trạng thái
  const defaultGrid = initialViews.find((v) => v.type === 'grid') || initialViews[0];
  if (defaultGrid) {
    await api(`/api/v1/views/${defaultGrid.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Tổng quan (Lưới)' }),
    });
    if (statusFieldId) {
      await api(`/api/v1/views/${defaultGrid.id}/groups`, {
        method: 'POST',
        body: JSON.stringify({ field_id: statusFieldId, direction: 'asc' }),
      });
    }
  }

  // Create remaining 7 views
  const extraViews = [
    {
      title: 'Bảng Kanban',
      type: 'kanban',
      meta_json: { stackFieldId: statusFieldId, stack_field_id: statusFieldId },
    },
    {
      title: 'Lịch triển khai',
      type: 'calendar',
      meta_json: { dateFieldId: dueFieldId, date_field_id: dueFieldId },
    },
    {
      title: 'Tiến độ (Timeline)',
      type: 'timeline',
      meta_json: {
        startDateFieldId: startFieldId,
        endDateFieldId: dueFieldId,
        start_field_id: startFieldId,
        end_field_id: dueFieldId,
        groupByFieldId: statusFieldId,
      },
    },
    {
      title: 'Biểu đồ Gantt',
      type: 'gantt',
      meta_json: {
        startDateFieldId: startFieldId,
        endDateFieldId: dueFieldId,
        start_field_id: startFieldId,
        end_field_id: dueFieldId,
      },
    },
    { title: 'Thư viện thẻ', type: 'gallery', meta_json: {} },
    { title: 'Danh sách gọn', type: 'list', meta_json: { groupFieldId: statusFieldId } },
    { title: 'Biểu mẫu tiếp nhận', type: 'form', meta_json: {} },
  ];

  for (const vw of extraViews) {
    const createdVw = await api(`/api/v1/tables/${tid}/views`, {
      method: 'POST',
      body: JSON.stringify(vw),
    });
    if (vw.type === 'list' && statusFieldId) {
      await api(`/api/v1/views/${createdVw.id}/groups`, {
        method: 'POST',
        body: JSON.stringify({ field_id: statusFieldId, direction: 'asc' }),
      }).catch(() => undefined);
    }
  }
  console.log('Created all 8 views on Kế hoạch triển khai.');

  // 8. Create 1 sample Interface ("Bảng điều hành dự án") with a published Record Review / Grid page
  const app = await api(`/api/v1/bases/${base.id}/classic-apps`, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Bảng điều hành dự án',
      color: '#166EE1',
      icon: 'layout-dashboard',
      style: 'bold',
    }),
  });
  await api(`/api/v1/classic-apps/${app.id}/pages`, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Tổng quan Công việc',
      layout: 'grid',
      source_table_id: tid,
      config_json: {
        userFilters: 'tabs',
        userFilterFieldId: statusFieldId,
        allowSearch: true,
        allowSort: true,
        allowFilter: true,
        allowPrint: true,
        allowExportCsv: true,
        allowAddRecordForm: true,
      },
    }),
  }).catch(() => undefined);

  await api(`/api/v1/classic-apps/${app.id}/publish`, {
    method: 'POST',
  }).catch(() => undefined);
  console.log(`Created sample Interface: ${app.title} (${app.id})`);
  console.log(`DONE! Sample base URL: http://localhost:3000/${ws.id}/${base.id}`);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
