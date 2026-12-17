import React, { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  Library,
  Sparkles,
  Volume2,
  VolumeX,
  Settings,
  CheckCircle2,
  Bot,
  PenTool,
  FolderOpen,
  FileText,
  Star,
  Search,
  X,
  Menu,
  ChevronDown,
  Send,
  ExternalLink,
  MessageCircle,
  Music,
  Globe,
  ClipboardList,
  UserCheck,
  Crown,
  Shield
} from 'lucide-react';
import { GradeId } from '../types/curriculum';
import { GRADES_DATA } from '../data/curriculumData';
import { GRADE1_SUPPORT_DRIVE_URL } from '../data/grade1SupportPlansData';
import { audioManager } from '../utils/audio';
import { WhatsAppContact } from './WhatsAppContact';
import { AudioSettingsModal } from './AudioSettingsModal';
import { useAuthPlatform } from '../context/AuthPlatformContext';

export type TabType =
  | 'units'
  | 'summaries'
  | 'books'
  | 'foundation'
  | 'kg'
  | 'quiz'
  | 'exams'
  | 'ai'
  | 'worksheets'
  | 'achievements'
  | 'dictionary'
  | 'support_plans'
  | 'whiteboard'
  | 'reading_path'
  | 'talaqah'
  | 'subscription'
  | 'spelling_champions'
  | 'grade1_workbook'
  | 'learning_games'
  | 'spelling'
  | 'songs'
  | 'non_native'
  | 'teacher_space'
  | 'parent_dashboard'
  | 'admin_dashboard'
  | 'home';

interface HeaderProps {
  currentGrade: GradeId;
  onSelectGrade: (grade: GradeId) => void;
  activeTab: TabType;
  onChangeTab: (tab: TabType) => void;
  stars: number;
  studentName: string;
  onOpenCertificate: () => void;
  onSearchQuery?: (q: string) => void;
  onOpenInstallModal?: () => void;
  onCopyPageLink?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentGrade,
  onSelectGrade,
  activeTab,
  onChangeTab,
  stars,
  studentName,
  onOpenCertificate: _onOpenCertificate,
  onSearchQuery,
  onOpenInstallModal,
  onCopyPageLink
}) => {
  const [isMuted, setIsMuted] = useState<boolean>(audioManager.getIsMuted());
  const [isAudioSettingsOpen, setIsAudioSettingsOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  const [isGradeDropdownOpen, setIsGradeDropdownOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchInput, setSearchInput] = useState<string>('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const {
    firebaseUser,
    isAdmin,
    profile,
    entitlement,
    platformSettings,
    openAuthModal,
    openPricingModal,
  } = useAuthPlatform();

  const currentCurriculum = GRADES_DATA[currentGrade] || GRADES_DATA.foundation;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsGradeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggleMute = () => {
    const muted = audioManager.toggleMute();
    setIsMuted(muted);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchQuery && searchInput.trim()) {
      onSearchQuery(searchInput.trim());
      setIsSearchOpen(false);
    }
  };

  return (
    <>
      <header
        dir="rtl"
        className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs"
      >
        {/* Top Saudi Emerald Utility Strip */}
        <div className="bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 text-white text-xs px-4 py-1.5 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 font-medium">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"></span>
            <span>منصة لغتي التعليمية الشاملة • المنهاج السعودي المعتمد (١٤٤٧-١٤٤٨هـ)</span>
            <span className="hidden lg:inline-flex items-center gap-1 font-mono text-[10px] bg-white/15 px-2 py-0.5 rounded-full text-emerald-100 border border-white/20">
              🌐 arabicksa.com
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-2 text-emerald-100 text-[11px] sm:text-xs">
            <a
              id="top-strip-grade1-support-drive-link"
              href={GRADE1_SUPPORT_DRIVE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black border border-amber-200 transition-all text-[11px] shadow-xs"
              title="فتح مجلد خطط دعم الصف الأول على Google Drive"
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-950" />
              <span>📁 خطط دعم الصف الأول (Google Drive)</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>

            <a
              id="top-strip-tiktok-live-link"
              href="https://www.tiktok.com/@arabiaeasy"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/30 hover:bg-rose-600 text-white font-bold border border-rose-300/40 transition-all text-[11px]"
              title="بث مباشر تيك توك: @arabiaeasy"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping"></span>
              <span>بث مباشر تيك توك: arabiaeasy</span>
            </a>

            <a
              id="top-strip-telegram-link"
              href="https://t.me/arabiaeasy"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-500/30 hover:bg-sky-500 text-white font-bold border border-sky-300/30 transition-all text-[11px]"
              title="انضم إلى قناة تلغرام @arabiaeasy"
            >
              <Send className="w-3 h-3 text-sky-200" />
              <span>تلغرام: @arabiaeasy</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>

            {onCopyPageLink && (
              <button
                id="top-strip-copy-link-btn"
                type="button"
                onClick={onCopyPageLink}
                className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-600/50 hover:bg-emerald-500 text-white font-bold border border-emerald-300/40 transition-all text-[11px] cursor-pointer"
                title="نسخ الرابط المباشر المخصص لهذه الصفحة"
              >
                <span>🔗</span>
                <span>رابط مخصص للصفحة</span>
              </button>
            )}

            <span className="hidden sm:inline opacity-50">|</span>
            <span className="hidden sm:inline">المملكة العربية السعودية 🇸🇦</span>
          </div>
        </div>

        {/* Main Header Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between min-h-16 py-1.5 sm:py-0 gap-2 sm:gap-3">
            {/* Brand Logo */}
            <div
              id="brand-logo-btn"
              onClick={() => onChangeTab('units')}
              className="flex items-center gap-2 sm:gap-2.5 cursor-pointer group select-none shrink-0"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform duration-200">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="flex flex-col justify-center">
                <div className="flex items-center gap-1.5 pb-0.5">
                  <span className="font-extrabold text-lg sm:text-2xl text-slate-900 tracking-tight font-alexandria leading-none">
                    لُغَتِي
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                    السعودية
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-1.5 sm:mt-2">
                  <span className="block text-[10px] sm:text-[11px] font-extrabold text-emerald-700 tracking-wider leading-none group-hover:text-emerald-800 transition-colors">
                    arabicksa.com
                  </span>
                  <span className="hidden sm:inline text-[9px] font-black text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded">
                    ArabiaEasy Prof SAID
                  </span>
                </div>
              </div>
            </div>

            {/* Direct Reading Pathway CTA Button */}
            <button
              id="header-direct-reading-pathway-btn"
              type="button"
              onClick={() => onChangeTab('reading_path')}
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 hover:from-emerald-500 hover:to-teal-600 text-white shadow-md hover:shadow-lg border border-emerald-400/40 active:scale-95 transition-all cursor-pointer group min-w-0 shrink"
              title="الانتقال إلى مسار الانطلاق في القراءة المتدرج (للمتعثرين والمتقدمين)"
            >
              <span className="text-sm sm:text-lg shrink-0">🚀</span>
              <div className="text-right min-w-0">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <span className="text-[11px] sm:text-sm font-black tracking-tight font-alexandria truncate">
                    الانطلاق في القراءة
                  </span>
                  <span className="hidden sm:inline-block bg-amber-400 text-amber-950 text-[9px] sm:text-[10px] px-1.5 py-0.2 rounded font-black shadow-xs shrink-0">
                    مسار القراءة 📖
                  </span>
                </div>
                <p className="text-[10px] text-emerald-100 hidden md:block leading-none mt-0.5">
                  جمل للمتعثرين • نصوص قصيرة • نصوص متقدمة
                </p>
              </div>
            </button>

            {/* Desktop Grade Dropdown */}
            <div className="relative hidden lg:block" ref={dropdownRef}>
              <button
                id="header-grade-dropdown-btn"
                type="button"
                onClick={() => setIsGradeDropdownOpen(!isGradeDropdownOpen)}
                className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-900 border border-slate-200 hover:border-emerald-300 rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
              >
                <div className="w-5 h-5 rounded-md bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                  {currentGrade.startsWith('kg') ? '🌱' : currentGrade === 'foundation' ? '✨' : '📖'}
                </div>
                <span>{currentCurriculum.name}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                    isGradeDropdownOpen ? 'rotate-180 text-emerald-700' : ''
                  }`}
                />
              </button>

              {isGradeDropdownOpen && (
                <div className="absolute top-full right-0 mt-1.5 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-2.5 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase tracking-wider">
                    اختر الصف أو القسم الدراسي:
                  </div>
                  <div className="space-y-2.5 max-h-84 overflow-y-auto">
                    {/* Intermediate Section */}
                    <div className="p-1.5 bg-indigo-50/60 rounded-xl border border-indigo-100 space-y-1">
                      <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-black text-indigo-900">
                        <span>القسم المتوسط (مذكرات المتوسطة)</span>
                        <button
                          type="button"
                          onClick={() => {
                            onChangeTab('summaries');
                            setIsGradeDropdownOpen(false);
                          }}
                          className="text-[9px] text-indigo-700 hover:underline font-bold cursor-pointer"
                        >
                          فتح المذكرات 📑
                        </button>
                      </div>
                      {(['intermediate1', 'intermediate2'] as GradeId[]).map((gId) => {
                        const gradeObj = GRADES_DATA[gId];
                        if (!gradeObj) return null;
                        const isSelected = currentGrade === gradeObj.id;
                        return (
                          <button
                            key={gradeObj.id}
                            id={`dropdown-grade-${gradeObj.id}`}
                            type="button"
                            onClick={() => {
                              onSelectGrade(gradeObj.id);
                              setIsGradeDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-1.5 rounded-lg text-xs font-bold text-right transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 text-white shadow-xs'
                                : 'hover:bg-white text-indigo-950'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs">📑</span>
                              <span>{gradeObj.name}</span>
                            </div>
                            <span
                              className={`text-[9px] px-1 rounded ${
                                isSelected
                                  ? 'bg-indigo-700 text-white'
                                  : 'bg-indigo-100 text-indigo-900'
                              }`}
                            >
                              مذكرات المتوسطة
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Primary Section */}
                    <div className="space-y-1">
                      <div className="px-1.5 text-[10px] font-bold text-slate-500">
                        القسم الابتدائي (الصفوف ١ - ٦)
                      </div>
                      {(['grade1', 'grade2', 'grade3', 'grade4', 'grade5', 'grade6'] as GradeId[]).map(
                        (gId) => {
                          const gradeObj = GRADES_DATA[gId];
                          if (!gradeObj) return null;
                          const isSelected = currentGrade === gradeObj.id;
                          return (
                            <button
                              key={gradeObj.id}
                              id={`dropdown-grade-${gradeObj.id}`}
                              type="button"
                              onClick={() => {
                                onSelectGrade(gradeObj.id);
                                setIsGradeDropdownOpen(false);
                              }}
                              className={`w-full flex items-center justify-between p-1.5 rounded-lg text-xs font-bold text-right transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                                  : 'hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs">📖</span>
                                <span>{gradeObj.name}</span>
                              </div>
                              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                            </button>
                          );
                        }
                      )}
                    </div>

                    {/* KG & Foundation Section */}
                    <div className="space-y-1 border-t border-slate-100 pt-1.5">
                      <div className="px-1.5 text-[10px] font-bold text-slate-500">
                        قسم الروضة والتأسيس
                      </div>
                      {(['kg1', 'kg2', 'foundation'] as GradeId[]).map((gId) => {
                        const gradeObj = GRADES_DATA[gId];
                        if (!gradeObj) return null;
                        const isSelected = currentGrade === gradeObj.id;
                        return (
                          <button
                            key={gradeObj.id}
                            id={`dropdown-grade-${gradeObj.id}`}
                            type="button"
                            onClick={() => {
                              onSelectGrade(gradeObj.id);
                              setIsGradeDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-1.5 rounded-lg text-xs font-bold text-right transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-sky-50 text-sky-900 border border-sky-200'
                                : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs">
                                {gradeObj.id === 'foundation' ? '✨' : '🌱'}
                              </span>
                              <span>{gradeObj.name}</span>
                            </div>
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right-Side Action Controls */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <div className="hidden sm:inline-flex">
                <WhatsAppContact
                  phoneNumber="33773659697"
                  displayNumber="+33 7 73 65 96 97"
                  variant="compact"
                />
              </div>

              <button
                id="search-toggle-btn"
                type="button"
                onClick={() => setIsSearchOpen(!isSearchOpen)}
                className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors cursor-pointer"
                title="بحث في الدروس والقواعد"
              >
                <Search className="w-5 h-5" />
              </button>

              {/* Audio Mute & Settings Group */}
              <div className="flex items-center gap-1 bg-slate-100/90 p-0.5 rounded-xl border border-slate-200">
                <button
                  id="audio-mute-toggle-btn"
                  type="button"
                  onClick={handleToggleMute}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isMuted
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-white text-emerald-700 shadow-xs hover:bg-emerald-50'
                  }`}
                  title={isMuted ? 'تفعيل الصوت' : 'كتم الصوت'}
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <button
                  id="audio-settings-modal-btn"
                  type="button"
                  onClick={() => setIsAudioSettingsOpen(true)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-white transition-colors cursor-pointer"
                  title="إعدادات واختبار النطق العربي واستوديو ElevenLabs"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>

              {onOpenInstallModal && (
                <button
                  id="header-install-app-btn"
                  type="button"
                  onClick={onOpenInstallModal}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-500 hover:opacity-95 text-white rounded-xl text-xs font-black shadow-xs transition-all active:scale-95 animate-pulse cursor-pointer"
                  title="تثبيت التطبيق على جهازك أو الانضمام لقناة تلغرام"
                >
                  <span>📲</span>
                  <span>تثبيت التطبيق</span>
                </button>
              )}

              <button
                id="student-stars-badge"
                type="button"
                onClick={() => onChangeTab('achievements')}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-gradient-to-r from-amber-100 to-amber-50 hover:from-amber-200 hover:to-amber-100 border border-amber-300 rounded-xl cursor-pointer transition-all shadow-2xs active:scale-95 select-none"
                title="لوحة الإنجازات والشهادات - انقر للاطلاع"
              >
                <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                <span className="text-sm font-extrabold text-amber-900">{stars}</span>
                <span className="text-xs font-bold text-amber-800 hidden sm:inline">نجمة</span>
              </button>

              <button
                id="mobile-menu-toggle-btn"
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="القائمة"
              >
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {/* Desktop Secondary Navigation Tabs Bar */}
          <div className="hidden md:flex items-center justify-between border-t border-slate-100 py-1.5 overflow-x-auto gap-3">
            <nav className="flex items-center gap-1">
              <button
                id="nav-tab-units"
                type="button"
                onClick={() => onChangeTab('units')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'units' || activeTab === 'home'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>الوحدات والدروس</span>
              </button>

              <button
                id="nav-tab-talaqah"
                type="button"
                onClick={() => onChangeTab('talaqah')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'talaqah'
                    ? 'bg-gradient-to-r from-emerald-800 to-teal-700 text-white shadow-md ring-2 ring-amber-300'
                    : 'text-emerald-950 bg-amber-50 hover:bg-amber-100 border border-amber-300 shadow-2xs'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>برنامج طلاقة</span>
                <span className="bg-emerald-700 text-white text-[9px] px-1.5 py-0.2 rounded-full font-black">
                  ١٦ محطة
                </span>
              </button>

              <button
                id="nav-tab-books"
                type="button"
                onClick={() => onChangeTab('books')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'books'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <Library className="w-3.5 h-3.5 text-emerald-400" />
                <span>كُتُب لُغَتِي المدرسية</span>
              </button>

              <button
                id="nav-tab-kg"
                type="button"
                onClick={() => onChangeTab('kg')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'kg'
                    ? 'bg-sky-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-sky-800 hover:bg-sky-50'
                }`}
              >
                <span>🌱</span>
                <span>روضة لغتي (KG)</span>
              </button>

              <button
                id="nav-tab-foundation"
                type="button"
                onClick={() => onChangeTab('foundation')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'foundation'
                    ? 'bg-gradient-to-r from-emerald-700 to-teal-800 text-white shadow-md ring-2 ring-emerald-400'
                    : 'text-emerald-900 bg-emerald-50/80 hover:bg-emerald-100 hover:text-emerald-950 border border-emerald-200 shadow-2xs'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>معمل التأسيس وفتح الرحمن 📖</span>
                <span className="bg-amber-400 text-slate-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                  جديد 🌟
                </span>
              </button>

              <button
                id="nav-tab-learning-games"
                type="button"
                onClick={() => onChangeTab('learning_games')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'learning_games'
                    ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md ring-2 ring-purple-300'
                    : 'text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 shadow-2xs'
                }`}
              >
                <span className="text-sm">🎮</span>
                <span>ألعاب التأسيس</span>
                <span className="bg-amber-400 text-slate-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                  جديد ⭐
                </span>
              </button>

              <button
                id="nav-tab-dictionary"
                type="button"
                onClick={() => onChangeTab('dictionary')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'dictionary'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 text-amber-500" />
                <span>القاموس الصوتي والمرئي</span>
                <span className="bg-amber-400 text-amber-950 text-[10px] px-1.5 py-0.2 rounded-full font-black">
                  0.5x 🐢
                </span>
              </button>

              <button
                id="nav-tab-quiz"
                type="button"
                onClick={() => onChangeTab('quiz')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'quiz'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>اختبارات الوحدات</span>
              </button>

              <button
                id="nav-tab-ai"
                type="button"
                onClick={() => onChangeTab('ai')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'ai'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-emerald-600" />
                <span>المعلم الذكي والمُعرب</span>
              </button>

              <button
                id="nav-tab-spelling-champions"
                type="button"
                onClick={() => onChangeTab('spelling_champions')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'spelling_champions' || activeTab === 'spelling'
                    ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 shadow-md ring-2 ring-amber-300'
                    : 'text-amber-900 hover:text-amber-950 hover:bg-amber-100/90 bg-amber-50/90 border border-amber-300/80 shadow-2xs'
                }`}
              >
                <span className="text-sm">📝</span>
                <span>أبطال الإملاء والتطبيقات</span>
                <span className="text-[9px] bg-rose-600 text-white px-1.5 py-0.2 rounded font-black shadow-xs">
                  جديد
                </span>
              </button>

              <button
                id="nav-tab-whiteboard"
                type="button"
                onClick={() => onChangeTab('whiteboard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'whiteboard'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md ring-2 ring-emerald-300'
                    : 'text-teal-800 hover:text-white hover:bg-teal-600 bg-teal-50 border border-teal-200 shadow-2xs'
                }`}
              >
                <PenTool className="w-3.5 h-3.5 text-amber-400" />
                <span>السبورة التفاعلية ✏️</span>
                <span className="text-[9px] bg-amber-400 text-amber-950 px-1 rounded font-bold">
                  جديد
                </span>
              </button>

              <button
                id="nav-tab-support-plans"
                type="button"
                onClick={() => onChangeTab('support_plans')}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'support_plans'
                    ? 'bg-rose-600 text-white shadow-md ring-2 ring-rose-300'
                    : 'text-rose-800 hover:text-white hover:bg-rose-600 bg-rose-100/90 border border-rose-300/80 shadow-2xs'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                <FolderOpen className="w-3.5 h-3.5" />
                <span>خطط الدعم (الصف الأول) 📁</span>
              </button>

              <button
                id="nav-tab-worksheets"
                type="button"
                onClick={() => onChangeTab('worksheets')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'worksheets'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>أوراق العمل</span>
              </button>

              <button
                id="nav-tab-songs"
                type="button"
                onClick={() => onChangeTab('songs')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  activeTab === 'songs'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-emerald-800 hover:bg-emerald-50'
                }`}
              >
                <Music className="w-3.5 h-3.5 text-emerald-500" />
                <span>الأناشيد التعليمية</span>
              </button>
            </nav>

            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
              <span>الطالب/ـة:</span>
              <span className="text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                {profile?.displayName || studentName}
              </span>
            </div>
          </div>

          {/* 3-Tracks & Accounts/Dashboards Smart Strip */}
          <div className="border-t border-slate-100 py-1.5 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1.5">
              <button
                id="track-saudi-btn"
                type="button"
                onClick={() => onChangeTab('units')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer border transition-colors ${
                  activeTab === 'units' || activeTab === 'home'
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                ١. المناهج السعودية
              </button>

              {platformSettings.nonNativeTrackEnabled && (
                <button
                  id="track-non-native-btn"
                  type="button"
                  onClick={() => onChangeTab('non_native')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer border flex items-center gap-1 transition-colors ${
                    activeTab === 'non_native'
                      ? 'bg-sky-700 text-white border-sky-800'
                      : 'bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  <span>٢. للناطقين بغيرها (A0–A2 + FR)</span>
                </button>
              )}

              {platformSettings.teacherSpaceEnabled && (
                <button
                  id="track-teacher-space-btn"
                  type="button"
                  onClick={() => onChangeTab('teacher_space')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer border flex items-center gap-1 transition-colors ${
                    activeTab === 'teacher_space'
                      ? 'bg-slate-900 text-white border-slate-950'
                      : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <ClipboardList className="w-3 h-3" />
                  <span>٣. فضاء المعلم</span>
                </button>
              )}

              <button
                id="track-ai-tutor-btn"
                type="button"
                onClick={() => onChangeTab('ai')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer border flex items-center gap-1 transition-colors ${
                  activeTab === 'ai'
                    ? 'bg-amber-400 text-slate-950 border-amber-500'
                    : 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100'
                }`}
              >
                <Bot className="w-3 h-3" />
                <span>المعلم الذكي AI</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                id="header-parent-dashboard-btn"
                type="button"
                onClick={() => onChangeTab('parent_dashboard')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer border transition-colors ${
                  activeTab === 'parent_dashboard'
                    ? 'bg-teal-700 text-white border-teal-800'
                    : 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100'
                }`}
              >
                لوحة ولي الأمر
              </button>

              {platformSettings.subscriptionsEnabled && (
                <button
                  id="header-pricing-btn"
                  type="button"
                  onClick={() => onChangeTab('subscription')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer flex items-center gap-1 transition-colors ${
                    activeTab === 'subscription'
                      ? 'bg-slate-900 text-amber-300 ring-2 ring-amber-400'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  <span>{entitlement.isTrialActive ? `تجربة (${entitlement.trialDaysRemaining}ي)` : 'الاشتراكات'}</span>
                </button>
              )}

              <button
                id="header-account-btn"
                type="button"
                onClick={openAuthModal}
                className="px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1"
              >
                <UserCheck className="w-3 h-3" />
                <span>{firebaseUser ? 'حسابي' : 'دخول'}</span>
              </button>

              {isAdmin && (
                <button
                  id="header-admin-dashboard-btn"
                  type="button"
                  onClick={() => onChangeTab('admin_dashboard')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                    activeTab === 'admin_dashboard'
                      ? 'bg-rose-700 text-white'
                      : 'bg-slate-900 text-amber-300 hover:bg-slate-800'
                  }`}
                >
                  <Shield className="w-3 h-3" />
                  <span>الإدارة</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {isSearchOpen && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  id="search-input-field"
                  type="text"
                  placeholder="ابحث عن درس أو قاعدة إملائية أو ظاهرة نحوية (مثال: اللام الشمسية، الهمزة المتوسطة، المبتدأ والخبر...)"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pr-9 pl-4 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-slate-800"
                  autoFocus
                />
              </div>
              <button
                id="search-submit-btn"
                type="submit"
                className="px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl hover:bg-emerald-800 transition-colors cursor-pointer"
              >
                بحث
              </button>
              <button
                id="search-close-btn"
                type="button"
                onClick={() => setIsSearchOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </form>
          </div>
        )}

        {/* Mobile Dropdown Navigation Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-5 space-y-3 max-h-[80vh] overflow-y-auto">
            <div>
              <p className="text-xs font-bold text-slate-400 mb-2">اختر الصف الدراسي:</p>
              <div className="grid grid-cols-3 gap-1.5">
                {Object.values(GRADES_DATA).map((grade) => (
                  <button
                    key={grade.id}
                    type="button"
                    onClick={() => {
                      onSelectGrade(grade.id);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`p-2 rounded-lg text-xs font-bold text-center border cursor-pointer ${
                      currentGrade === grade.id
                        ? 'bg-emerald-700 text-white border-emerald-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {grade.id === 'foundation' ? 'التأسيس' : grade.name.replace('الصف ', '')}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onChangeTab('units');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'units' || activeTab === 'home'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'text-slate-700'
                }`}
              >
                <BookOpen className="w-4 h-4 text-emerald-600" />
                <span>الوحدات والدروس</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('talaqah');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-black ${
                  activeTab === 'talaqah'
                    ? 'bg-emerald-700 text-white'
                    : 'text-emerald-950 bg-amber-50 border border-amber-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>برنامج «طلاقة» للقراءة</span>
                </div>
                <span className="text-[10px] bg-emerald-700 text-white px-2 py-0.5 rounded-full">
                  ١٦ محطة
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('subscription');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-black ${
                  activeTab === 'subscription'
                    ? 'bg-slate-900 text-amber-300'
                    : 'text-slate-900 bg-amber-100/70 border border-amber-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-600" />
                  <span>الاشتراكات (٥ ر.س / ٧ أيام مجاناً)</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('books');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'books' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <Library className="w-4 h-4 text-emerald-600" />
                <span>كُتُب لُغَتِي المدرسية</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('kg');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'kg' ? 'bg-sky-50 text-sky-800' : 'text-slate-700'
                }`}
              >
                <span>🌱</span>
                <span>روضة لغتي (KG)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('foundation');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-black ${
                  activeTab === 'foundation'
                    ? 'bg-emerald-100 text-emerald-950 font-black'
                    : 'text-slate-800 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  <span>معمل التأسيس وفتح الرحمن 📖</span>
                </div>
                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full">
                  جديد 🌟
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('learning_games');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-black ${
                  activeTab === 'learning_games'
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'text-purple-950 bg-purple-50 border border-purple-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">🎮</span>
                  <span>ألعاب التأسيس (الرحلة والمسارات الـ ٥)</span>
                </div>
                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full">
                  جديد ⭐
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('dictionary');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'dictionary' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-emerald-600" />
                  <span>القاموس الصوتي والمرئي</span>
                </div>
                <span className="bg-amber-400 text-amber-950 text-[10px] px-2 py-0.5 rounded-full font-black">
                  0.5x للمخارج 🐢
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('quiz');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'quiz' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>اختبارات الوحدات</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('ai');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'ai' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <Bot className="w-4 h-4 text-emerald-600" />
                <span>المعلم الذكي AI والمُعرب</span>
              </button>

              {platformSettings.nonNativeTrackEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeTab('non_native');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                    activeTab === 'non_native' ? 'bg-sky-50 text-sky-900' : 'text-slate-700'
                  }`}
                >
                  <Globe className="w-4 h-4 text-sky-600" />
                  <span>العربية للناطقين بغيرها (A0–A2)</span>
                </button>
              )}

              {platformSettings.teacherSpaceEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeTab('teacher_space');
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                    activeTab === 'teacher_space' ? 'bg-slate-100 text-slate-900' : 'text-slate-700'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 text-slate-700" />
                  <span>فضاء المعلم</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onChangeTab('parent_dashboard');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'parent_dashboard' ? 'bg-teal-50 text-teal-900' : 'text-slate-700'
                }`}
              >
                <UserCheck className="w-4 h-4 text-teal-700" />
                <span>لوحة تحكم ولي الأمر</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('spelling_champions');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'spelling_champions' || activeTab === 'spelling'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'text-amber-950 bg-amber-50 border border-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">📝</span>
                  <span>أبطال الإملاء والتطبيقات الكتابية</span>
                </div>
                <span className="text-[10px] bg-rose-600 text-white font-black px-1.5 py-0.5 rounded-full">
                  جديد
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('whiteboard');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'whiteboard'
                    ? 'bg-teal-600 text-white shadow-md'
                    : 'text-teal-900 bg-teal-50/80 border border-teal-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <PenTool className="w-4 h-4 text-amber-500" />
                  <span>السبورة التفاعلية الذكية للمعلمين</span>
                </div>
                <span className="text-[10px] bg-amber-400 text-amber-950 font-black px-1.5 py-0.5 rounded-full">
                  جديد ✨
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('support_plans');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'support_plans'
                    ? 'bg-rose-50 text-rose-900 border border-rose-200'
                    : 'text-slate-700'
                }`}
              >
                <FolderOpen className="w-4 h-4 text-rose-600" />
                <span>خطط الدعم والملفات (الصف الأول)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('worksheets');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'worksheets' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>أوراق العمل</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('songs');
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 p-2.5 rounded-xl text-sm font-bold ${
                  activeTab === 'songs' ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'
                }`}
              >
                <Music className="w-4 h-4 text-emerald-600" />
                <span>الأناشيد التعليمية</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('achievements');
                  setIsMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-between p-2.5 rounded-xl text-sm font-bold bg-amber-50 text-amber-900 border border-amber-300"
              >
                <div className="flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  <span>رصيد النجوم والشهادات</span>
                </div>
                <span className="font-extrabold">{stars} ★</span>
              </button>

              {onOpenInstallModal && (
                <button
                  id="mobile-install-app-btn"
                  type="button"
                  onClick={() => {
                    onOpenInstallModal();
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-purple-600 via-fuchsia-500 to-pink-500 text-white font-black text-xs flex items-center justify-between shadow-md active:scale-95 transition-transform"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">📲</span>
                    <span>تثبيت التطبيق على الهاتف / الحاسوب</span>
                  </div>
                  <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">مجاني</span>
                </button>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <a
                  href="https://www.tiktok.com/@arabiaeasy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full p-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-rose-950 text-white border border-rose-500/40 text-xs font-bold flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                    <span>بث مباشر تيك توك: arabiaeasy</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 opacity-70" />
                </a>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="https://t.me/arabiaeasy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5 text-sky-600" />
                    <span>تلغرام @arabiaeasy</span>
                  </a>
                  <a
                    href="https://wa.me/33773659697"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                    <span>واتساب الدروس</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Audio Settings & ElevenLabs Studio Modal */}
      <AudioSettingsModal
        isOpen={isAudioSettingsOpen}
        onClose={() => setIsAudioSettingsOpen(false)}
      />
    </>
  );
};
