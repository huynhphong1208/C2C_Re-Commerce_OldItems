/**
 * Cấu hình menu dùng chung – điền sẵn link của CẢ 3 THÀNH VIÊN theo 00_QUY_UOC_CHUNG.md (Mục 3.1).
 * Chủ sở hữu: TV2.
 */

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  owner?: 'TV1' | 'TV2' | 'TV3';
}

export const STOREFRONT_NAV_LINKS = [
  { label: 'Trang chủ', href: '/' },
  { label: 'Tìm kiếm', href: '/tim-kiem' },
  { label: 'Gần tôi', href: '/gan-toi' },
  { label: 'Điểm tái chế', href: '/diem-tai-che' },
  { label: 'Chiến dịch', href: '/campaign/thu-6-xanh' },
  { label: 'Blog Sống xanh', href: '/blog' },
];

export const ACCOUNT_SIDEBAR_LINKS: NavItem[] = [
  { label: 'Hồ sơ cá nhân', href: '/tai-khoan/ho-so', icon: 'User', owner: 'TV1' },
  { label: 'Đơn mua', href: '/tai-khoan/don-mua', icon: 'Package', owner: 'TV1' },
  { label: 'Ví ReLoop', href: '/tai-khoan/vi', icon: 'Wallet', owner: 'TV1' },
  { label: 'Điểm Xanh', href: '/tai-khoan/diem-xanh', icon: 'Leaf', owner: 'TV3' },
  { label: 'Tin nhắn & Offer', href: '/tai-khoan/tin-nhan', icon: 'MessageSquare', owner: 'TV2' },
  { label: 'Thông báo', href: '/tai-khoan/thong-bao', icon: 'Bell', owner: 'TV2' },
];

export const SELLER_SIDEBAR_LINKS: NavItem[] = [
  { label: 'Quản lý tin đăng', href: '/kenh-nguoi-ban/tin-dang', icon: 'Shirt', owner: 'TV2' },
  { label: 'Đăng tin mới', href: '/kenh-nguoi-ban/dang-tin', icon: 'PlusCircle', owner: 'TV2' },
  { label: 'Đơn bán', href: '/kenh-nguoi-ban/don-ban', icon: 'Truck', owner: 'TV1' },
  { label: 'Ví & Rút tiền', href: '/tai-khoan/vi', icon: 'Wallet', owner: 'TV1' },
];

export const ADMIN_SIDEBAR_LINKS: NavItem[] = [
  // TV3 – Dashboard BI & Marketing
  { label: 'Dashboard Tổng quan', href: '/admin/dashboard/tong-quan', icon: 'BarChart3', owner: 'TV3' },
  { label: 'Giám sát Escrow', href: '/admin/dashboard/escrow', icon: 'ShieldCheck', owner: 'TV3' },
  { label: 'An toàn vận hành', href: '/admin/dashboard/an-toan', icon: 'AlertTriangle', owner: 'TV3' },
  // TV2 – Duyệt tin & Danh mục
  { label: 'Duyệt tin đăng', href: '/admin/duyet-tin', icon: 'CheckSquare', owner: 'TV2' },
  { label: 'Danh mục & Thương hiệu', href: '/admin/danh-muc', icon: 'FolderTree', owner: 'TV2' },
  // TV1 – Khiếu nại, Tài chính & Hệ thống
  { label: 'Phân xử khiếu nại', href: '/admin/khieu-nai', icon: 'Scale', owner: 'TV1' },
  { label: 'Duyệt rút tiền', href: '/admin/rut-tien', icon: 'Banknote', owner: 'TV1' },
  { label: 'Người dùng & KYC', href: '/admin/nguoi-dung', icon: 'Users', owner: 'TV1' },
  { label: 'Nhật ký Audit & Login', href: '/admin/nhat-ky', icon: 'FileText', owner: 'TV1' },
  // TV3 – Marketing
  { label: 'Voucher', href: '/admin/marketing/voucher', icon: 'Ticket', owner: 'TV3' },
  { label: 'Chiến dịch UTM', href: '/admin/marketing/campaign', icon: 'Megaphone', owner: 'TV3' },
  { label: 'Referral', href: '/admin/marketing/referral', icon: 'Share2', owner: 'TV3' },
];
