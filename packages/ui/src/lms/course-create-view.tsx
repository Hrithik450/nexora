import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, ImagePlus } from 'lucide-react';
import type { LmsClient } from '@lms/sdk';
import { Button } from '../components/button.js';
import { Card } from '../components/card.js';
import { Input, Select, Textarea } from '../components/form-controls.js';
import { toast } from '../components/toast.js';

export interface CourseCreateViewProps {
  api: LmsClient;
  onCancel: () => void;
  onCreated: (courseId: string) => void;
}

export function CourseCreateView({ api, onCancel, onCreated }: CourseCreateViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Engineering');
  const [level, setLevel] = useState('Intermediate');
  const [language, setLanguage] = useState('English');
  const [outcomesText, setOutcomesText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [instructorBio, setInstructorBio] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreview(null);
      return;
    }
    const url = URL.createObjectURL(thumbnailFile);
    setThumbnailPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Course title is required.');
      return;
    }
    if (!thumbnailFile) {
      setError('Course thumbnail is required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const learningOutcomes = outcomesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const requirements = requirementsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

      const { course } = await api.createCourse({
        title: title.trim(),
        description: description.trim(),
        category: category.trim() || 'Engineering',
        level: level.trim() || 'Intermediate',
        language: language.trim() || 'English',
        learningOutcomes,
        requirements,
        instructorBio: instructorBio.trim(),
        isPublished,
      });

      try {
        await api.uploadCourseThumbnail(course.id, thumbnailFile);
        toast.success('Course created');
      } catch (thumbErr: unknown) {
        toast.error(
          thumbErr instanceof Error
            ? `Course created, but thumbnail upload failed: ${thumbErr.message}`
            : 'Course created, but thumbnail upload failed. Upload it inside Manage Course.',
        );
      }

      onCreated(course.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create course';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5b3df5] underline-offset-4 hover:underline cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Courses
        </button>
        <h1 className="pt-1 text-2xl font-bold tracking-[-0.02em] text-[#1c1d1f] sm:text-3xl">
          Create New Course
        </h1>
        <p className="text-xs text-[#6a6f73] sm:text-sm">
          Enter the course details and metadata. You can upload videos, attach resources, and
          assign instructors or learners right after creation.
        </p>
      </div>

      {error ? (
        <div className="rounded-[6px] border border-[#f5c2b8] bg-[#fff5f5] p-3.5 text-xs font-medium text-[#b32d0f]">
          {error}
        </div>
      ) : null}

      {/* Course Details & Metadata */}
      <Card className="space-y-5 p-6">
        <div className="border-b border-[#eaecf0] pb-3">
          <h2 className="text-base font-bold text-[#1c1d1f]">Course Details & Metadata</h2>
          <p className="text-xs text-[#6a6f73]">
            Core information displayed on the Course Overview page.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-1.5 lg:col-span-2">
            <label className="block text-xs font-bold text-[#1c1d1f]">
              Course Thumbnail <span className="text-[#b42318]">*</span>
            </label>
            <label className="flex w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[#c4b5fd] bg-[#faf8ff] p-4 text-center transition hover:border-[#5b3df5]">
              {thumbnailPreview ? (
                <div className="w-full max-w-sm space-y-2">
                  <img
                    src={thumbnailPreview}
                    alt="Course thumbnail preview"
                    className="aspect-video w-full rounded-[8px] border border-[#e4e7ec] object-cover"
                  />
                  <p className="truncate text-xs font-semibold text-[#101828]">
                    {thumbnailFile?.name}
                  </p>
                  <span className="inline-flex items-center rounded-[8px] border border-[#e4e7ec] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] shadow-2xs">
                    Change thumbnail
                  </span>
                </div>
              ) : (
                <>
                  <ImagePlus className="h-6 w-6 text-[#5b3df5]" />
                  <p className="mt-2 text-xs font-bold text-[#101828]">
                    Upload course thumbnail
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#667085]">
                    PNG, JPG, or WebP (16:9 recommended)
                  </p>
                  <span className="mt-3 inline-flex items-center rounded-[8px] border border-[#e4e7ec] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] shadow-2xs">
                    Choose image
                  </span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setThumbnailFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </label>
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <label className="block text-xs font-bold text-[#1c1d1f]">Course Title</label>
            <Input
              required
              placeholder="e.g., Distributed Systems & Cloud Architecture"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <label className="block text-xs font-bold text-[#1c1d1f]">Course Description</label>
            <Textarea
              placeholder="Describe the skills, architecture patterns, and outcomes covered..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Category</label>
              <Input
                placeholder="Engineering"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Skill Level</label>
              <Select value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1c1d1f]">Language</label>
              <Input
                placeholder="English"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">
              What Students Will Learn (one per line)
            </label>
            <Textarea
              placeholder="Design fault-tolerant microservices&#10;Implement streaming video security"
              value={outcomesText}
              onChange={(e) => setOutcomesText(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1c1d1f]">
              Requirements (one per line)
            </label>
            <Textarea
              placeholder="Basic TypeScript knowledge&#10;Modern web browser"
              value={requirementsText}
              onChange={(e) => setRequirementsText(e.target.value)}
            />
          </div>

          <div className="space-y-1.5 lg:col-span-2">
            <label className="block text-xs font-bold text-[#1c1d1f]">Instructor Bio</label>
            <Input
              placeholder="Brief bio of the lead instructor or department..."
              value={instructorBio}
              onChange={(e) => setInstructorBio(e.target.value)}
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#2d2f31]">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="accent-[#6d28d2]"
          />
          Publish course immediately (visible to assigned students)
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#eaecf0] pt-3">
          <Button size="sm" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={submitting || !title.trim() || !thumbnailFile}
          >
            <Check className="h-3.5 w-3.5" />
            {submitting ? 'Creating...' : 'Create Course'}
          </Button>
        </div>
      </Card>
    </form>
  );
}
