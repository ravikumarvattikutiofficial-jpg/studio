
"use client";

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getAuth, signInWithEmailAndPassword, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Loader2, LogIn, BadgeInfo } from 'lucide-react';
import Link from 'next/link';
import type { UserProfile } from '@/lib/types';
import { allMenuItems } from '@/lib/navigation';


const loginSchema = z.object({
  email: z.string().email({ message: "Invalid email address." }),
  employeeId: z.string().min(1, { message: "Employee ID is required." }),
  password: z.string().min(1, { message: "Password is required." }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const auth = getAuth();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      employeeId: '',
      password: '',
    },
  });

  const getRedirectPath = (userProfile: UserProfile | null): string => {
      if (!userProfile?.permissions) return '/login';

      if (userProfile.permissions.admin?.read) {
          return '/front-office'; 
      }
      
      for (const item of allMenuItems) {
          if (userProfile.permissions[item.page]?.read) {
              return item.href;
          }
      }
      return '/login';
  }

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      const userCredential = await signInWithEmailAndPassword(auth, data.email, data.password);
      const loggedInUser = userCredential.user;

      // Fetch user profile to determine redirect path
      const userDocRef = doc(db, 'users', loggedInUser.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const userProfile = { uid: loggedInUser.uid, ...userDoc.data() } as UserProfile;
        
        if (userProfile.locked) {
            await auth.signOut();
            toast({
                variant: 'destructive',
                title: 'Account Locked',
                description: 'Your account is locked. Please contact an administrator.',
            });
            setIsLoading(false);
            return;
        }

        if (userProfile.employeeId.toLowerCase() !== data.employeeId.toLowerCase()) {
            await auth.signOut();
            toast({
                variant: 'destructive',
                title: 'Login Failed',
                description: 'Invalid credentials. Please check your Employee ID.',
            });
             setIsLoading(false);
            return;
        }


        const redirectPath = getRedirectPath(userProfile);
        
        if (redirectPath === '/login') {
             await auth.signOut();
             toast({
                variant: 'destructive',
                title: 'No Permissions',
                description: 'You do not have permission to access any pages. Please contact an administrator.',
            });
        } else {
            toast({
                title: "Login Successful",
                description: "Welcome back!",
            });
            router.push(redirectPath);
        }

      } else {
         await auth.signOut();
         toast({
            variant: 'destructive',
            title: 'Login Failed',
            description: "User profile not found.",
        });
      }

    } catch (error: any) {
      let errorMessage = "An unknown error occurred.";
      if (error.code === 'auth/user-not-found' || error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
        errorMessage = 'Invalid email or password. Please try again.';
      }
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: errorMessage,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-svh bg-background p-4 overflow-hidden">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl font-bold text-primary">Renova Century Login</CardTitle>
          <CardDescription>Enter your credentials to access the patient tracker.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="admin@renova.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="employeeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Employee ID</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., RCH1234" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
                Sign In
              </Button>
               <div className="text-center">
                <Link href="/forgot-password" passHref>
                  <Button variant="link" className="px-0">Forgot Password?</Button>
                </Link>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
