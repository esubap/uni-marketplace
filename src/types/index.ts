export type ThemeMode = 'light' | 'dark';
export type LanguageCode = 'en' | 'am' | 'om';
export type UserRole = 'student' | 'moderator' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned';

export type ProductCondition =
  | 'Brand New'
  | 'Like New'
  | 'Good'
  | 'Used'
  | 'Needs Repair';

export type ProductStatus = 'pending' | 'active' | 'rejected' | 'sold' | 'hidden';
export type PurchaseRequestStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled';
export type ReportStatus = 'pending' | 'reviewing' | 'resolved' | 'dismissed';

export interface UserProfile {
  id: string;
  full_name: string;
  username: string;
  department: string;
  year_of_study: string;
  email: string;
  phone: string;
  avatar_url: string | null;
  bio: string | null;
  role: UserRole;
  status: AccountStatus;
  preferred_language: LanguageCode;
  preferred_theme: ThemeMode;
  created_at: string;
  updated_at: string;
}

export interface CategoryItem {
  id: number;
  name_en: string;
  name_am: string;
  name_om: string;
  slug: string;
  icon: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface ProductItem {
  id: string;
  user_id: string;
  category_id: number;
  title: string;
  description: string;
  price: number;
  condition: ProductCondition;
  location: string;
  image_urls: string[];
  status: ProductStatus;
  views_count: number;
  created_at: string;
  updated_at: string;
  seller?: UserProfile | null;
  category?: CategoryItem | null;
}

export interface PurchaseRequestItem {
  id: string;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  offered_price: number;
  message: string | null;
  meeting_location: string | null;
  preferred_date: string | null;
  status: PurchaseRequestStatus;
  created_at: string;
  updated_at: string;
  product?: ProductItem | null;
  buyer?: UserProfile | null;
  seller?: UserProfile | null;
}

export interface ConversationItem {
  id: string;
  product_id: string | null;
  buyer_id: string;
  seller_id: string;
  created_at: string;
  updated_at: string;
  product?: ProductItem | null;
  other_user?: UserProfile | null;
  last_message?: ChatMessageItem | null;
  unread_count: number;
}

export interface ChatMessageItem {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  deleted_for?: string[];
  edited_at?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  reported_user_id: string | null;
  product_id: string | null;
  reason: string;
  description: string | null;
  status: ReportStatus;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  reporter?: UserProfile | null;
  product?: ProductItem | null;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
}

export interface AdminLogItem {
  id: string;
  actor_id: string | null;
  action: string;
  target_user_id: string | null;
  description: string;
  created_at: string;
  actor?: UserProfile | null;
}

export interface RegisterPayload {
  fullName: string;
  username: string;
  department: string;
  yearOfStudy: string;
  phone: string;
  email: string;
  password: string;
  preferredLanguage: LanguageCode;
  preferredTheme: ThemeMode;
}
