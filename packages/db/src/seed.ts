import { eq } from 'drizzle-orm';
import { hashPassword } from '@lms/auth';
import { db, pool } from './client.js';
import { courses, courseStudents, courseTeachers, platformSettings, users } from './schema.js';

export async function seedDatabase() {
  const existingSettings = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 1));
  if (existingSettings.length === 0) {
    await db.insert(platformSettings).values({
      id: 1,
      siteName: 'Nexora',
      allowTeacherDownloadToggle: false,
      sessionTtlMinutes: 480,
    });
  }

  const existingAdmin = await db
    .select()
    .from(users)
    .where(eq(users.email, 'admin@lms.local'));

  let adminId: string;
  if (existingAdmin.length === 0) {
    const [admin] = await db
      .insert(users)
      .values({
        email: 'admin@lms.local',
        name: 'System Admin',
        passwordHash: await hashPassword('Admin@12345'),
        role: 'admin',
        canManageUsers: true,
        isActive: true,
      })
      .returning({ id: users.id });
    adminId = admin.id;
  } else {
    adminId = existingAdmin[0].id;
  }

  const existingTeacher = await db
    .select()
    .from(users)
    .where(eq(users.email, 'teacher@lms.local'));

  let teacherId: string;
  if (existingTeacher.length === 0) {
    const [teacher] = await db
      .insert(users)
      .values({
        email: 'teacher@lms.local',
        name: 'Lead Instructor',
        passwordHash: await hashPassword('Teacher@12345'),
        role: 'teacher',
        canManageUsers: false,
        isActive: true,
      })
      .returning({ id: users.id });
    teacherId = teacher.id;
  } else {
    teacherId = existingTeacher[0].id;
  }

  const existingStudent = await db
    .select()
    .from(users)
    .where(eq(users.email, 'student@lms.local'));

  let studentId: string;
  if (existingStudent.length === 0) {
    const [student] = await db
      .insert(users)
      .values({
        email: 'student@lms.local',
        name: 'Alex Student',
        passwordHash: await hashPassword('Student@12345'),
        role: 'student',
        canManageUsers: false,
        isActive: true,
      })
      .returning({ id: users.id });
    studentId = student.id;
  } else {
    studentId = existingStudent[0].id;
  }

  const existingCourses = await db.select().from(courses);
  if (existingCourses.length === 0) {
    const [course] = await db
      .insert(courses)
      .values({
        title: 'Foundations of Modern Engineering',
        description:
          'Starter course assigned to the demo teacher and student accounts so you can test streaming videos, view-only PDFs, and downloadable resources.',
        category: 'Engineering',
        level: 'Intermediate',
        language: 'English',
        learningOutcomes: [
          'Design scalable full-stack architectures with clear module boundaries',
          'Implement role-based access control across web, mobile, and API tiers',
          'Deliver protected streaming-only video lectures and controlled study packs',
          'Track learner progress, timestamped notes, and Q&A threads cleanly',
        ],
        requirements: [
          'Basic familiarity with TypeScript or modern web development',
          'A modern browser or mobile device for streaming lectures',
        ],
        instructorBio:
          'Engineering faculty focused on distributed systems, secure media delivery, and production web architectures.',
        isPublished: true,
        createdBy: adminId,
      })
      .returning({ id: courses.id });

    await db.insert(courseTeachers).values({
      courseId: course.id,
      teacherId,
    });
    await db.insert(courseStudents).values({
      courseId: course.id,
      studentId,
    });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  seedDatabase()
    .then(async () => {
      console.log('Database seeded successfully');
      await pool.end();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await pool.end();
      process.exit(1);
    });
}
