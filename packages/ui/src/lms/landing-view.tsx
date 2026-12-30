import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Star,
  Users,
  X,
} from "lucide-react";
import type { LmsClient } from "@lms/sdk";
import type { Course } from "@lms/shared";
import catCloudComputing from "../assets/cat-cloud-computing.jpg";
import catDataScience from "../assets/cat-data-science.jpg";
import catGenerativeAi from "../assets/cat-generative-ai.jpg";
import catItCerts from "../assets/cat-it-certifications.jpg";
import courseCloud from "../assets/course-cloud.jpg";
import courseFullstack from "../assets/course-fullstack.jpg";
import courseMl from "../assets/course-ml.jpg";
import courseSecurity from "../assets/course-security.jpg";
import heroBanner1 from "../assets/hero-banner-1.jpg";
import heroBanner2 from "../assets/hero-banner-2.jpg";
import { PublicNavbar } from "./public-navbar.js";
import type { InfoPageSlug } from "./router.js";
import { SiteFooter } from "./site-footer.js";
import { Badge } from "../components/badge.js";
import { Button } from "../components/button.js";
import { Card } from "../components/card.js";
import { Skeleton } from "../components/skeleton.js";

export interface LandingViewProps {
  api?: LmsClient;
  siteName?: string;
  isAuthenticated?: boolean;
  dashboardLabel?: string;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenDashboard?: () => void;
  onOpenCourse?: (courseId: string) => void;
  onSearch?: (query: string) => void;
  onOpenPage?: (slug: InfoPageSlug) => void;
  onLogout?: () => void;
}

const HERO_SLIDES = [
  {
    title: "Stay ahead with skills that scale your career",
    subtitle:
      "Stream HD video lectures, explore curated research notes, and learn inside a protected workspace.",
    cta: "Get started",
    image: heroBanner1,
    imageAlt: "Isometric 3D frosted glass learning architecture",
  },
  {
    title: "Structured learning for students and teams",
    subtitle:
      "Role-based access for Admins, Instructors, and Students with streaming-only video protection.",
    cta: "Log in now",
    image: heroBanner2,
    imageAlt: "Protected streaming media glass architecture",
  },
];

const SKILL_CARDS = [
  {
    title: "Engineering",
    category: "Engineering",
    fallbackCount: 17,
    image: catGenerativeAi,
  },
  {
    title: "Cloud Computing",
    category: "Cloud Computing",
    fallbackCount: 5,
    image: catCloudComputing,
  },
  {
    title: "Data Science",
    category: "Data Science",
    fallbackCount: 6,
    image: catDataScience,
  },
];

const POPULAR_COURSES = [
  {
    title: "Modern Full-Stack Engineering & Architecture",
    instructor: "Lead Engineering Faculty",
    rating: "4.9",
    reviews: "12,480",
    badge: "Bestseller",
    tag: "Web Development",
    image: courseFullstack,
  },
  {
    title: "Applied Cryptography & Zero-Trust Systems",
    instructor: "Security Systems Lab",
    rating: "4.8",
    reviews: "6,310",
    badge: "Highest Rated",
    tag: "Security & Cloud",
    image: courseSecurity,
  },
  {
    title: "Data Engineering & Machine Learning Pipelines",
    instructor: "Applied AI Guild",
    rating: "4.9",
    reviews: "9,140",
    badge: "Bestseller",
    tag: "Data Science",
    image: courseMl,
  },
  {
    title: "Cloud Infrastructure & Kubernetes Mastery",
    instructor: "Infrastructure Faculty",
    rating: "4.7",
    reviews: "5,820",
    badge: "Hot & New",
    tag: "IT Certifications",
    image: courseCloud,
  },
];

const COURSE_COVERS = [courseFullstack, courseSecurity, courseMl, courseCloud];

function coverForCourse(course: Course, index: number): string {
  const cat = course.category.toLowerCase();
  if (cat.includes("security") || cat.includes("crypto")) return courseSecurity;
  if (cat.includes("data") || cat.includes("ai") || cat.includes("ml"))
    return courseMl;
  if (cat.includes("cloud") || cat.includes("cert")) return courseCloud;
  return COURSE_COVERS[index % COURSE_COVERS.length];
}

export function LandingView({
  api,
  siteName = "Nexora",
  isAuthenticated = false,
  dashboardLabel = "Dashboard",
  onOpenLogin,
  onOpenRegister,
  onOpenDashboard,
  onOpenCourse,
  onSearch,
  onOpenPage,
  onLogout,
}: LandingViewProps) {
  const [bannerOpen, setBannerOpen] = useState(true);
  const [slideIdx, setSlideIdx] = useState(0);
  const [activeTab, setActiveTab] = useState("All");
  const [showAllCourses, setShowAllCourses] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  useEffect(() => {
    const updateIndicator = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    updateIndicator();
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [activeTab, courses]);

  useEffect(() => {
    if (!api) {
      setLoadingCourses(false);
      return;
    }
    let cancelled = false;
    setLoadingCourses(true);
    api
      .listPublicCourses()
      .then((res) => {
        if (!cancelled) setCourses(res.courses);
      })
      .catch(() => {
        if (!cancelled) setCourses([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const slide = HERO_SLIDES[slideIdx];
  const tabs = useMemo(() => {
    const cats = Array.from(
      new Set(courses.map((c) => c.category).filter(Boolean)),
    );
    return ["All", ...cats];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter(
      (c) => activeTab === "All" || c.category === activeTab,
    );
  }, [courses, activeTab]);

  const visibleCourses = showAllCourses
    ? filteredCourses
    : filteredCourses.slice(0, 4);

  const handleSelectCourse = (courseId: string) => {
    if (isAuthenticated && onOpenCourse) {
      onOpenCourse(courseId);
    } else {
      onOpenLogin();
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#2d2f31]">
      {/* Top mint-cyan announcement bar matching Udemy */}
      {bannerOpen ? (
        <div className="relative flex items-center justify-center bg-[#b7ece8] px-9 py-1.5 text-center text-xs text-[#1c1d1f]">
          <p>
            <span className="font-bold">{siteName} Learning</span> |{" "}
            <button
              type="button"
              onClick={
                isAuthenticated && onOpenDashboard
                  ? onOpenDashboard
                  : onOpenRegister
              }
              className="font-bold underline hover:text-[#5022c3] cursor-pointer"
            >
              {isAuthenticated
                ? "Welcome back. Open your dashboard to manage or watch your courses."
                : "Create your student account or sign in to access your assigned courses."}
            </button>
          </p>
          <button
            type="button"
            onClick={() => setBannerOpen(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#1c1d1f] hover:bg-black/10 cursor-pointer"
            aria-label="Dismiss banner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Classic Udemy White Navbar */}
      <PublicNavbar
        siteName={siteName}
        api={api}
        isAuthenticated={isAuthenticated}
        dashboardLabel={dashboardLabel}
        courses={courses}
        showLandingLinks
        onLogoClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        onSearch={
          onSearch ??
          (() => {
            document
              .getElementById("tracks")
              ?.scrollIntoView({ behavior: "smooth" });
          })
        }
        onOpenCourse={handleSelectCourse}
        onOpenDashboard={onOpenDashboard}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onLogout={onLogout}
      />

      {/* Contained Purple Hero Banner */}
      <section className="mx-auto max-w-[1340px] px-0 sm:px-6 pt-0 sm:pt-2">
        <div className="relative overflow-hidden bg-[#1c1d1f] sm:rounded-[4px]">
          <img
            src={slide.image}
            alt={slide.imageAlt}
            className="h-[340px] w-full object-cover object-right sm:h-[400px]"
          />

          {/* Subtle gradient scrim on left for mobile readability */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1c1d1f]/85 via-[#6d28d2]/30 to-transparent sm:from-transparent sm:via-transparent" />

          {/* Floating White Left Card */}
          <div className="relative z-10 mx-4 -mt-12 mb-5 bg-white p-6 shadow-xl sm:absolute sm:left-14 sm:top-1/2 sm:mx-0 sm:mb-0 sm:mt-0 sm:w-[420px] sm:-translate-y-1/2 sm:p-7">
            <h1 className="text-2xl font-bold leading-tight tracking-[-0.02em] text-[#1c1d1f] sm:text-[32px]">
              {slide.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#2d2f31]">
              {slide.subtitle}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button onClick={slideIdx === 0 ? onOpenRegister : onOpenLogin}>
                {slide.cta}
              </Button>
            </div>
          </div>

          {/* Left / Right Carousel Arrows */}
          <button
            type="button"
            onClick={() =>
              setSlideIdx(
                (i) => (i - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
              )
            }
            aria-label="Previous slide"
            className="absolute left-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1c1d1f] shadow-md hover:bg-[#f7f9fa] sm:flex cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % HERO_SLIDES.length)}
            aria-label="Next slide"
            className="absolute right-3 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#1c1d1f] shadow-md hover:bg-[#f7f9fa] sm:flex cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </section>

      <main className="mx-auto max-w-[1340px] space-y-16 px-4 py-12 sm:px-6">
        {/* Asymmetric Skill Cards Section (Matching Udemy Screenshot) */}
        <section
          id="skills"
          className="grid scroll-mt-24 items-center gap-8 lg:grid-cols-12"
        >
          <div className="space-y-3 lg:col-span-3">
            <h2 className="text-2xl font-bold leading-tight tracking-[-0.02em] text-[#1c1d1f] sm:text-[30px]">
              Learn <em className="italic font-semibold">essential</em> career
              and life skills
            </h2>
            <p className="text-sm leading-relaxed text-[#6a6f73]">
              {siteName} helps you build in-demand skills fast and advance your
              career with authenticated courses and protected study materials.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-3 lg:col-span-9">
            {SKILL_CARDS.map((item) => {
              const liveCount = courses.filter(
                (c) => c.category.toLowerCase() === item.category.toLowerCase(),
              ).length;
              const courseCount = liveCount > 0 ? liveCount : item.fallbackCount;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => {
                    if (onSearch) {
                      onSearch(item.category);
                    } else {
                      setActiveTab(item.category);
                      document
                        .getElementById("tracks")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }
                  }}
                  className="group relative overflow-hidden rounded-[12px] border border-[#d1d7dc] bg-[#f7f9fa] text-left transition hover:shadow-lg cursor-pointer"
                >
                  <div className="aspect-[4/4.3] w-full overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="mx-3 -mt-14 mb-3 relative z-10 rounded-[10px] border border-[#d1d7dc]/70 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#6a6f73]">
                      <Users className="h-3.5 w-3.5" /> {courseCount} courses
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-[#1c1d1f]">
                        {item.title}
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#1c1d1f] transition group-hover:translate-x-1" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Tabbed Course Preview */}
        <section id="tracks" className="scroll-mt-24 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-3xl">
                Skills to transform your career and life
              </h2>
              <p className="text-sm text-[#6a6f73]">
                {isAuthenticated
                  ? "Explore available courses, streaming lectures, and study resources on Nexora."
                  : "Sign in with your account to unlock courses, streaming lectures, and study resources assigned to you."}
              </p>
            </div>
            {filteredCourses.length > 1 || showAllCourses ? (
              <button
                type="button"
                onClick={() => {
                  if (filteredCourses.length > 4 || showAllCourses) {
                    setShowAllCourses((prev) => !prev);
                  } else if (onSearch && activeTab !== "All") {
                    onSearch(activeTab);
                  }
                }}
                className="ml-auto shrink-0 self-end text-sm font-bold text-[#6d28d2] hover:text-[#5022c3] hover:underline cursor-pointer"
              >
                {showAllCourses
                  ? "Show less"
                  : `View all (${filteredCourses.length})`}
              </button>
            ) : null}
          </div>

          <div className="relative flex flex-nowrap items-center gap-6 overflow-x-auto border-b border-[#d1d7dc] [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            {tabs.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  ref={(el) => {
                    tabBtnRefs.current[tab] = el;
                  }}
                  type="button"
                  onClick={(e) => {
                    setActiveTab(tab);
                    e.currentTarget.scrollIntoView({
                      behavior: "smooth",
                      inline: "center",
                      block: "nearest",
                    });
                  }}
                  className={`shrink-0 whitespace-nowrap pb-3 text-sm font-bold transition-colors duration-200 cursor-pointer ${
                    active
                      ? "text-[#1c1d1f]"
                      : "text-[#6a6f73] hover:text-[#1c1d1f]"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[2px] bg-[#1c1d1f] transition-all duration-300 ease-out"
              style={{
                transform: `translateX(${tabIndicator.left}px)`,
                width: `${tabIndicator.width}px`,
              }}
            />
          </div>

          {loadingCourses ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <Card key={idx} className="overflow-hidden !p-0">
                  <Skeleton className="aspect-video w-full rounded-none" />
                  <div className="space-y-2.5 p-3.5">
                    <Skeleton className="h-4 w-5/6" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3.5 w-20" />
                  </div>
                </Card>
              ))}
            </div>
          ) : visibleCourses.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[#6a6f73]">
              No published courses available matching your filter yet.
            </Card>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleCourses.map((c, idx) => {
                const secs = c.totalDurationSeconds ?? 0;
                const durationChip =
                  secs >= 3600
                    ? `${(secs / 3600).toFixed(1).replace(/\.0$/, "")} total hours`
                    : secs >= 60
                      ? `${Math.round(secs / 60)} mins`
                      : null;
                const ratingVal = (c.averageRating ?? 0).toFixed(1);
                const revCount = c.reviewCount ?? 0;

                return (
                  <Card
                    key={c.id}
                    className="flex flex-col justify-between gap-3 !p-3"
                  >
                    <div className="space-y-2.5">
                      <div
                        onClick={() => handleSelectCourse(c.id)}
                        className="group relative aspect-video cursor-pointer overflow-hidden rounded-[6px] border border-[#d1d7dc]/80 bg-[#1c1d1f]"
                      >
                        <img
                          src={
                            api?.resolveAssetUrl(c.thumbnailUrl) ??
                            coverForCourse(c, idx)
                          }
                          alt={c.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <h3 className="line-clamp-2 min-h-[2.75rem] text-base font-bold leading-snug text-[#1c1d1f]">
                        {c.title}
                      </h3>
                      <p className="line-clamp-1 text-xs text-[#6a6f73]">
                        {c.category}
                      </p>
                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-medium text-[#475467]">
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5 font-semibold text-[#1c1d1f]">
                          <Star className="h-3 w-3 fill-[#b4690e] text-[#b4690e]" />
                          {ratingVal}
                        </span>
                        <span className="rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5">
                          {revCount} {revCount === 1 ? "rating" : "ratings"}
                        </span>
                        {durationChip ? (
                          <span className="rounded-[4px] border border-[#d1d7dc] bg-white px-2 py-0.5">
                            {durationChip}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        size="sm"
                        onClick={() => handleSelectCourse(c.id)}
                      >
                        View course
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <SiteFooter
        siteName={siteName}
        onOpenLogin={onOpenLogin}
        onOpenRegister={onOpenRegister}
        onOpenPage={onOpenPage}
        onSelectTopic={(topic) => {
          const matchedTab = tabs.find(
            (t) =>
              topic.toLowerCase().includes(t.toLowerCase()) ||
              t.toLowerCase().includes(topic.toLowerCase()),
          );
          if (matchedTab) {
            setActiveTab(matchedTab);
          } else {
            setActiveTab("All");
          }
          document
            .getElementById("tracks")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
      />
    </div>
  );
}
