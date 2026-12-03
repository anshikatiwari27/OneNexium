"use client"

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";

import { useCompleteOnboarding } from "@/features/workspace/store";
import {
  User,
  Briefcase,
  Rocket,
  Check,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Palette,
} from "lucide-react";
import { BRAND_GRADIENT } from "@/shared/lib/brand";

const ROLES = [
  { id: "founder", label: "Founder / CEO", icon: "🚀" },
  { id: "developer", label: "Developer", icon: "💻" },
  { id: "designer", label: "Designer", icon: "🎨" },
  { id: "marketer", label: "Marketer", icon: "📈" },
  { id: "product", label: "Product Manager", icon: "📋" },
  { id: "student", label: "Student", icon: "🎓" },
  { id: "other", label: "Other", icon: "✨" },
];

const GOALS = [
  { id: "build-saas", label: "Build a SaaS product", icon: "🏗️" },
  { id: "landing-page", label: "Create a landing page", icon: "🌐" },
  { id: "internal-tool", label: "Build an internal tool", icon: "🔧" },
  { id: "portfolio", label: "Make a portfolio", icon: "💼" },
  { id: "ecommerce", label: "Launch an online store", icon: "🛍️" },
  { id: "explore", label: "Just exploring", icon: "🔍" },
];

type OnboardingStep =
  | "welcome"
  | "profile"
  | "role"
  | "goal"
  | "business"
  | "complete";

const STEPS: OnboardingStep[] = [
  "welcome",
  "profile",
  "role",
  "goal",
  "business",
  "complete",
];

const INDUSTRIES = [
  "SaaS",
  "E-commerce",
  "Agency",
  "Creator",
  "Education",
  "Healthcare",
  "Finance",
  "Other",
];

const BRAND_COLORS = [
  { id: "#2563EB", label: "Blue" },
  { id: "#6D28D9", label: "Violet" },
  { id: "#059669", label: "Emerald" },
  { id: "#DC2626", label: "Red" },
  { id: "#EA580C", label: "Orange" },
  { id: "#0F172A", label: "Slate" },
];

const FONT_STYLES = [
  { id: "modern-sans", label: "Modern sans" },
  { id: "classic-serif", label: "Classic serif" },
  { id: "geometric", label: "Geometric" },
  { id: "playful", label: "Playful" },
];

function StepIndicator({ currentStep }: { currentStep: OnboardingStep }) {
  const currentIndex = STEPS.indexOf(currentStep);
  return (
    <div className="flex items-center gap-2">
      {STEPS.slice(0, -1).map((step, i) => (
        <div key={step} className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full transition-all duration-300"
            style={{
              background:
                i <= currentIndex ? BRAND_GRADIENT : "var(--border)",
              transform: i === currentIndex ? "scale(1.3)" : "scale(1)",
            }}
          />
          {i < STEPS.length - 2 && (
            <div
              className="w-6 h-0.5 rounded-full transition-colors duration-300"
              style={{
                background:
                  i < currentIndex
                    ? "linear-gradient(90deg, #0a0a0a, #333333)"
                    : "var(--border)",
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export default function OnboardingFlow({
  userName,
  onComplete,
}: {
  userName: string;
  onComplete: () => void;
}) {
  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [displayName, setDisplayName] = useState(userName || "");
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedGoal, setSelectedGoal] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [industry, setIndustry] = useState<string>("");
  const [brandColor, setBrandColor] = useState<string>(BRAND_COLORS[0]!.id);
  const [fontStyle, setFontStyle] = useState<string>(FONT_STYLES[0]!.id);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const persistOnboarding = useCompleteOnboarding();

  const goNext = () => {
    const idx = STEPS.indexOf(step);
    if (idx < STEPS.length - 1) setStep(STEPS[idx + 1]!);
  };

  const goBack = () => {
    const idx = STEPS.indexOf(step);
    if (idx > 0) setStep(STEPS[idx - 1]!);
  };

  const handleFinish = async () => {
    setIsSubmitting(true);
    try {
      await persistOnboarding({
        displayName: displayName.trim() || userName || "User",
        role: selectedRole || "other",
        goal: selectedGoal || "explore",
        businessName: businessName.trim() || undefined,
        industry: industry || undefined,
        brandColor: brandColor || undefined,
        fontStyle: fontStyle || undefined,
      });
      setStep("complete");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      {/* Background effects */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 40%, #0a0a0a, transparent)",
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(#0a0a0a 1px, transparent 1px), linear-gradient(90deg, #0a0a0a 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      <div className="relative z-10 w-full max-w-lg px-6">
        {/* Step indicator */}
        {step !== "complete" && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex justify-center mb-10"
          >
            <StepIndicator currentStep={step} />
          </motion.div>
        )}

        <AnimatePresence mode="wait">
          {/* Step 1: Welcome */}
          {step === "welcome" && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", bounce: 0.5, delay: 0.1 }}
                className="w-20 h-20 rounded-2xl mx-auto mb-6 flex items-center justify-center text-white shadow-lg shadow-[#0a0a0a]/20"
                style={{ background: BRAND_GRADIENT }}
              >
                <Sparkles className="w-10 h-10" />
              </motion.div>
              <h1 className="text-3xl font-bold text-foreground mb-3">
                Welcome to OneNexium
              </h1>
              <p className="text-foreground/50 mb-10 max-w-sm mx-auto leading-relaxed">
                Let’s set up your account in just a few quick steps so we can
                personalize your experience.
              </p>
              <button
                onClick={goNext}
                className="inline-flex items-center gap-2 px-8 py-3 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 cursor-pointer"
                style={{ background: BRAND_GRADIENT }}
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}

          {/* Step 2: Profile */}
          {step === "profile" && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div
                className="w-14 h-14 rounded-xl mx-auto mb-5 flex items-center justify-center text-white"
                style={{ background: BRAND_GRADIENT }}
              >
                <User className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                What should we call you?
              </h2>
              <p className="text-foreground/40 mb-8 text-sm">
                This is how you’ll appear across OneNexium
              </p>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full max-w-xs mx-auto block bg-background border border-foreground/10 rounded-xl px-4 py-3 text-foreground text-center text-lg font-medium placeholder:text-foreground/25 outline-none focus:border-[#0a0a0a]/40 focus:shadow-sm focus:shadow-[#0a0a0a]/10 transition-all"
                autoFocus
              />
              <div className="flex items-center justify-center gap-3 mt-10">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium text-foreground/50 hover:text-foreground hover:bg-foreground/5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  onClick={goNext}
                  disabled={!displayName.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 disabled:opacity-40 cursor-pointer"
                  style={{ background: BRAND_GRADIENT }}
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* Step 3: Role */}
          {step === "role" && (
            <motion.div
              key="role"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div
                className="w-14 h-14 rounded-xl mx-auto mb-5 flex items-center justify-center text-white"
                style={{ background: BRAND_GRADIENT }}
              >
                <Briefcase className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                What best describes you?
              </h2>
              <p className="text-foreground/40 mb-8 text-sm">
                This helps us tailor your experience
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
                {ROLES.map((role) => (
                  <button
                    key={role.id}
                    onClick={() => setSelectedRole(role.id)}
                    className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-left text-sm font-medium transition-all cursor-pointer ${
                      selectedRole === role.id
                        ? "border-[#0a0a0a]/40 bg-[#0a0a0a]/5 text-[#0a0a0a] shadow-sm shadow-[#0a0a0a]/10"
                        : "border-[#0a0a0a]/8 text-foreground/70 hover:border-[#0a0a0a]/15 hover:bg-[#0a0a0a]/[0.02]"
                    }`}
                  >
                    <span className="text-lg">{role.icon}</span>
                    {role.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-3 mt-10">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium text-foreground/50 hover:text-foreground hover:bg-foreground/5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  onClick={goNext}
                  disabled={!selectedRole}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 disabled:opacity-40 cursor-pointer"
                  style={{ background: BRAND_GRADIENT }}
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* Step 4: Goal */}
          {step === "goal" && (
            <motion.div
              key="goal"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div
                className="w-14 h-14 rounded-xl mx-auto mb-5 flex items-center justify-center text-white"
                style={{ background: BRAND_GRADIENT }}
              >
                <Rocket className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                What’s your main goal?
              </h2>
              <p className="text-foreground/40 mb-8 text-sm">
                We’ll customize your workspace accordingly
              </p>
              <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
                {GOALS.map((goal) => (
                  <button
                    key={goal.id}
                    onClick={() => setSelectedGoal(goal.id)}
                    className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-left text-sm font-medium transition-all cursor-pointer ${
                      selectedGoal === goal.id
                        ? "border-[#0a0a0a]/40 bg-[#0a0a0a]/5 text-[#0a0a0a] shadow-sm shadow-[#0a0a0a]/10"
                        : "border-[#0a0a0a]/8 text-foreground/70 hover:border-[#0a0a0a]/15 hover:bg-[#0a0a0a]/[0.02]"
                    }`}
                  >
                    <span className="text-lg">{goal.icon}</span>
                    {goal.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-3 mt-10">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium text-foreground/50 hover:text-foreground hover:bg-foreground/5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  onClick={goNext}
                  disabled={!selectedGoal}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 disabled:opacity-40 cursor-pointer"
                  style={{ background: BRAND_GRADIENT }}
                >
                  Continue
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {/* Step 5: Business details */}
          {step === "business" && (
            <motion.div
              key="business"
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div
                className="w-14 h-14 rounded-xl mx-auto mb-5 flex items-center justify-center text-white"
                style={{ background: BRAND_GRADIENT }}
              >
                <Palette className="w-7 h-7" />
              </div>
              <h2 className="text-2xl font-bold text-foreground mb-2">
                Tell us about your business
              </h2>
              <p className="text-foreground/40 mb-8 text-sm">
                We’ll use this to tailor every project the AI builds for you
              </p>

              <div className="max-w-sm mx-auto space-y-5 text-left">
                <div>
                  <label className="block text-xs font-medium text-foreground/60 mb-1.5">
                    Business name
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Acme Inc."
                    className="w-full bg-background border border-foreground/10 rounded-xl px-4 py-2.5 text-foreground text-sm placeholder:text-foreground/25 outline-none focus:border-[#0a0a0a]/40 transition-all"
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/60 mb-1.5">
                    Industry
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {INDUSTRIES.map((ind) => (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setIndustry(ind)}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                          industry === ind
                            ? "border-[#0a0a0a]/40 bg-[#0a0a0a]/5 text-[#0a0a0a]"
                            : "border-[#0a0a0a]/8 text-foreground/60 hover:border-[#0a0a0a]/15"
                        }`}
                      >
                        {ind}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/60 mb-1.5">
                    Brand color
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {BRAND_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setBrandColor(c.id)}
                        aria-label={c.label}
                        className={`w-8 h-8 rounded-full border-2 transition-all cursor-pointer ${
                          brandColor === c.id
                            ? "border-foreground scale-110"
                            : "border-transparent hover:scale-105"
                        }`}
                        style={{ background: c.id }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-foreground/60 mb-1.5">
                    Font style
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {FONT_STYLES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFontStyle(f.id)}
                        className={`px-3 py-2 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                          fontStyle === f.id
                            ? "border-[#0a0a0a]/40 bg-[#0a0a0a]/5 text-[#0a0a0a]"
                            : "border-[#0a0a0a]/8 text-foreground/60 hover:border-[#0a0a0a]/15"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 mt-10">
                <button
                  onClick={goBack}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-medium text-foreground/50 hover:text-foreground hover:bg-foreground/5 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <button
                  onClick={handleFinish}
                  disabled={!businessName.trim() || isSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 disabled:opacity-40 cursor-pointer"
                  style={{ background: BRAND_GRADIENT }}
                >
                  {isSubmitting ? "Setting up..." : "Finish Setup"}
                  {!isSubmitting && <Check className="w-4 h-4" />}
                </button>
              </div>
            </motion.div>
          )}

          {/* Step 6: Complete */}
          {step === "complete" && (
            <motion.div
              key="complete"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", bounce: 0.5, delay: 0.15 }}
                className="w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center text-white shadow-lg shadow-[#0a0a0a]/20"
                style={{ background: BRAND_GRADIENT }}
              >
                <Check className="w-10 h-10" />
              </motion.div>
              <h2 className="text-3xl font-bold text-foreground mb-3">
                You’re all set, {displayName.split(" ")[0]}!
              </h2>
              <p className="text-foreground/50 mb-10 max-w-sm mx-auto leading-relaxed">
                Your account is ready. Let’s start building something
                extraordinary.
              </p>
              <button
                onClick={onComplete}
                className="inline-flex items-center gap-2 px-8 py-3 rounded-xl text-white font-semibold transition-all hover:shadow-lg hover:shadow-[#0a0a0a]/25 cursor-pointer"
                style={{ background: BRAND_GRADIENT }}
              >
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
