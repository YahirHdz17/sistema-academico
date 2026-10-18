--
-- PostgreSQL database dump
--

\restrict 67O7LpdwfH0Pho8rowJaX9wRuTkbM9UQgO0qdgrWFe7cuSzguNJcU9elsIgrKGH

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: usuarios; Type: TABLE DATA; Schema: public; Owner: academico_user
--

INSERT INTO public.usuarios (id, email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, activo, refresh_token_hash, ultimo_login, created_at, updated_at, intentos_fallidos, bloqueado_hasta, debe_cambiar_password) VALUES ('739262ff-0dda-492a-85b5-d1e67f9f7943', 'coronajoseluis201@gmail.com', '$2a$12$bfEWCjDzAvsh7eHxKTUxuuD0Afdx41KEye4p7Wl4op0VlPAFppxfO', 'Jose Luis', 'Corona', 'Juan', '7268954123', true, '853480569ff469918da82c65c0b3c8f131417964dd784407107e9d19c933b0dc', '2026-10-18 05:30:53.492673+00', '2026-10-18 05:24:25.058164+00', '2026-10-18 05:30:53.492673+00', 0, NULL, true) ON CONFLICT DO NOTHING;
INSERT INTO public.usuarios (id, email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, activo, refresh_token_hash, ultimo_login, created_at, updated_at, intentos_fallidos, bloqueado_hasta, debe_cambiar_password) VALUES ('90d1f31e-259b-4f13-8ce1-486aee4e8c8e', 'tareasdeadriuaemex@gmail.com', '$2a$12$LN4U.I3njdrNCGv0WRxSGuUb6U3vODfZvkA3vaLcKnEwNoX40ChPm', 'Adriana', 'Quiroz', 'Flores', '7568952156', true, '8690a5a7e612d26933264b10f477bfe8212c22aee79e125107cbf5bb78575ca1', '2026-10-18 05:12:05.380703+00', '2026-10-18 05:10:27.856061+00', '2026-10-18 05:31:48.411932+00', 0, NULL, true) ON CONFLICT DO NOTHING;
INSERT INTO public.usuarios (id, email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, activo, refresh_token_hash, ultimo_login, created_at, updated_at, intentos_fallidos, bloqueado_hasta, debe_cambiar_password) VALUES ('22014c80-1d8e-4d58-98f6-9791a6254869', 'admin@escuela.edu.mx', '$2a$12$jzb.8zcC1.vWXGziI16KeuLA12JSNI30K.NhJQmPdsqfojZk/YOwq', 'Administrador', 'Sistema', NULL, NULL, true, 'a8bd573111b98ddd32431edfbce5ee1673bafda5ffb3c5cbcdb721c6fb89e61b', '2026-10-18 04:00:12.147573+00', '2026-10-18 04:00:01.996077+00', '2026-10-18 05:51:39.571013+00', 0, NULL, false) ON CONFLICT DO NOTHING;
INSERT INTO public.usuarios (id, email, password_hash, nombre, apellido_paterno, apellido_materno, telefono, activo, refresh_token_hash, ultimo_login, created_at, updated_at, intentos_fallidos, bloqueado_hasta, debe_cambiar_password) VALUES ('b312e66b-3b60-4245-bb73-a804ab85479a', 'serch1144l@gmail.com', '$2a$12$JmyubypA0qhCSV2y/WlVS.ZG1qebbWxy2oTpdGBDlTS9bOUWGy1Ki', 'Sergio', 'Guerrero', 'Hernandez', '7224171549', true, '18002d9fbd8088b4acd4694a7dfde74ac9e2cf1bffb36ff646aba740a1efd69c', '2026-10-18 05:57:26.532967+00', '2026-10-18 04:45:07.519576+00', '2026-10-18 05:57:26.532967+00', 0, NULL, false) ON CONFLICT DO NOTHING;


--
-- Data for Name: estudiantes; Type: TABLE DATA; Schema: public; Owner: academico_user
--

INSERT INTO public.estudiantes (id, usuario_id, matricula, carrera, semestre, estatus, fecha_ingreso, created_at, updated_at) OVERRIDING SYSTEM VALUE VALUES (11, 'b312e66b-3b60-4245-bb73-a804ab85479a', '1010', '(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones', 1, 'ACTIVO', '2026-10-18', '2026-10-18 04:45:07.519576+00', '2026-10-18 04:45:07.519576+00') ON CONFLICT DO NOTHING;


--
-- Data for Name: jefes_carrera; Type: TABLE DATA; Schema: public; Owner: academico_user
--

INSERT INTO public.jefes_carrera (id, usuario_id, carrera, created_at) OVERRIDING SYSTEM VALUE VALUES (1, '90d1f31e-259b-4f13-8ce1-486aee4e8c8e', '(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones', '2026-10-18 05:10:27.856061+00') ON CONFLICT DO NOTHING;


--
-- Data for Name: profesores; Type: TABLE DATA; Schema: public; Owner: academico_user
--

INSERT INTO public.profesores (id, usuario_id, numero_empleado, departamento, especialidad, activo, fecha_alta, fecha_baja, created_at, updated_at) OVERRIDING SYSTEM VALUE VALUES (1, '739262ff-0dda-492a-85b5-d1e67f9f7943', '1000', 'Sistemas y Computación', 'Programación', true, '2026-10-18', NULL, '2026-10-18 05:24:25.058164+00', '2026-10-18 05:24:25.058164+00') ON CONFLICT DO NOTHING;


--
-- Data for Name: roles_usuarios; Type: TABLE DATA; Schema: public; Owner: academico_user
--

INSERT INTO public.roles_usuarios (usuario_id, rol_id, asignado_en) VALUES ('22014c80-1d8e-4d58-98f6-9791a6254869', 4, '2026-10-18 04:00:02.015612+00') ON CONFLICT DO NOTHING;
INSERT INTO public.roles_usuarios (usuario_id, rol_id, asignado_en) VALUES ('b312e66b-3b60-4245-bb73-a804ab85479a', 1, '2026-10-18 04:45:07.519576+00') ON CONFLICT DO NOTHING;
INSERT INTO public.roles_usuarios (usuario_id, rol_id, asignado_en) VALUES ('90d1f31e-259b-4f13-8ce1-486aee4e8c8e', 3, '2026-10-18 05:10:27.856061+00') ON CONFLICT DO NOTHING;
INSERT INTO public.roles_usuarios (usuario_id, rol_id, asignado_en) VALUES ('739262ff-0dda-492a-85b5-d1e67f9f7943', 2, '2026-10-18 05:24:25.058164+00') ON CONFLICT DO NOTHING;


--
-- Name: estudiantes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: academico_user
--

SELECT pg_catalog.setval('public.estudiantes_id_seq', 11, true);


--
-- Name: jefes_carrera_id_seq; Type: SEQUENCE SET; Schema: public; Owner: academico_user
--

SELECT pg_catalog.setval('public.jefes_carrera_id_seq', 1, true);


--
-- Name: profesores_id_seq; Type: SEQUENCE SET; Schema: public; Owner: academico_user
--

SELECT pg_catalog.setval('public.profesores_id_seq', 1, true);


--
-- PostgreSQL database dump complete
--

\unrestrict 67O7LpdwfH0Pho8rowJaX9wRuTkbM9UQgO0qdgrWFe7cuSzguNJcU9elsIgrKGH

UPDATE usuarios SET debe_cambiar_password = FALSE
 WHERE email IN ('serch1144l@gmail.com','tareasdeadriuaemex@gmail.com','coronajoseluis201@gmail.com');
