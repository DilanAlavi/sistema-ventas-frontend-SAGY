import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Info, Loader2, Lock, User as UserIcon } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { consumeLogoutReason, useAuth } from '@/auth/auth-context';
import { ErrorAlert, Field } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCompany } from '@/hooks/use-company';
import { getErrorMessage } from '@/lib/api';

const schema = z.object({
  username: z.string().trim().min(1, 'Ingresa tu usuario'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});
type LoginForm = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: company } = useCompany();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice] = useState(() => consumeLogoutReason());

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { username: '', password: '' },
  });

  const onSubmit = async (values: LoginForm) => {
    setError(null);
    try {
      await login(values.username, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/', { replace: true });
    } catch (e) {
      setError(getErrorMessage(e, 'No se pudo iniciar sesión'));
    }
  };

  const name = company?.name ?? 'SAGY';

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Panel de marca (solo escritorio) */}
      <div className="relative hidden overflow-hidden bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-sidebar-primary/25 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 size-96 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          {company?.logo ? (
            <img src={company.logo} alt="" className="size-11 rounded-xl bg-white object-contain p-1" />
          ) : (
            <div className="flex size-11 items-center justify-center rounded-xl bg-sidebar-primary text-xl font-bold text-white">
              {name[0]}
            </div>
          )}
          <span className="text-xl font-semibold text-white">{name}</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-semibold text-white">
            Sistema de Ventas e Inventarios
          </h2>
          <p className="mt-4 text-lg text-sidebar-muted">
            Gestiona tus sucursales, almacenes y equipo desde un solo lugar.
          </p>
        </div>
        <p className="relative text-sm text-sidebar-muted">
          © {new Date().getFullYear()} {name}
        </p>
      </div>

      {/* Formulario */}
      <div className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            {company?.logo ? (
              <img src={company.logo} alt="" className="size-10 rounded-lg object-contain" />
            ) : (
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-white">
                {name[0]}
              </div>
            )}
            <span className="text-lg font-semibold">{name}</span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight">Iniciar sesión</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Ingresa con tu usuario y contraseña
          </p>

          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
            <ErrorAlert message={error} />

            <Field label="Usuario" htmlFor="username" error={errors.username?.message}>
              <div className="relative">
                <UserIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  autoComplete="username"
                  autoFocus
                  placeholder="ej: admin1"
                  className="h-11 pl-9"
                  aria-invalid={!!errors.username}
                  {...register('username')}
                />
              </div>
            </Field>

            <Field label="Contraseña" htmlFor="password" error={errors.password?.message}>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="h-11 pr-10 pl-9"
                  aria-invalid={!!errors.password}
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>

            <Button type="submit" size="lg" className="mt-2 h-11 w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {isSubmitting ? 'Ingresando…' : 'Ingresar'}
            </Button>
            {isSubmitting && (
              <p className="text-center text-xs text-muted-foreground">
                Si el servidor estaba inactivo, el primer ingreso puede tardar unos segundos.
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
