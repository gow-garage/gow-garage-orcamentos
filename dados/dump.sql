--
-- PostgreSQL database dump
--

\restrict gowgarage

-- Dumped from database version 17.12 (Debian 17.12-1.pgdg13+1)
-- Dumped by pg_dump version 17.12 (Debian 17.12-1.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: orcamento_itens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orcamento_itens (
    id integer NOT NULL,
    orcamento_id integer,
    tipo text,
    ref_id integer,
    descricao text,
    quantidade numeric(10,2),
    valor_unitario numeric(12,2),
    CONSTRAINT orcamento_itens_tipo_check CHECK ((tipo = ANY (ARRAY['peca'::text, 'servico'::text])))
);


--
-- Name: COLUMN orcamento_itens.ref_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.orcamento_itens.ref_id IS 'Id da peça/serviço no outro módulo (opcional; descrição e preço são copiados)';


--
-- Name: orcamento_itens_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.orcamento_itens_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: orcamento_itens_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.orcamento_itens_id_seq OWNED BY public.orcamento_itens.id;


--
-- Name: orcamentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.orcamentos (
    id integer NOT NULL,
    cliente_nome text,
    cliente_telefone text,
    placa text,
    veiculo text,
    status text DEFAULT 'rascunho'::text,
    total numeric(12,2) DEFAULT 0,
    criado_em timestamp with time zone DEFAULT now(),
    criado_por text
);


--
-- Name: TABLE orcamentos; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.orcamentos IS 'Orçamentos e ordens de serviço';


--
-- Name: COLUMN orcamentos.veiculo; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.orcamentos.veiculo IS 'Texto livre: modelo/ano';


--
-- Name: COLUMN orcamentos.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.orcamentos.status IS 'rascunho -> aprovado -> em_execucao -> pronto -> entregue (ou recusado)';


--
-- Name: orcamentos_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.orcamentos_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: orcamentos_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.orcamentos_id_seq OWNED BY public.orcamentos.id;


--
-- Name: orcamento_itens id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orcamento_itens ALTER COLUMN id SET DEFAULT nextval('public.orcamento_itens_id_seq'::regclass);


--
-- Name: orcamentos id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orcamentos ALTER COLUMN id SET DEFAULT nextval('public.orcamentos_id_seq'::regclass);


--
-- Data for Name: orcamento_itens; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.orcamento_itens (id, orcamento_id, tipo, ref_id, descricao, quantidade, valor_unitario) FROM stdin;
\.


--
-- Data for Name: orcamentos; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.orcamentos (id, cliente_nome, cliente_telefone, placa, veiculo, status, total, criado_em, criado_por) FROM stdin;
\.


--
-- Name: orcamento_itens_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.orcamento_itens_id_seq', 1, false);


--
-- Name: orcamentos_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.orcamentos_id_seq', 1, false);


--
-- Name: orcamento_itens orcamento_itens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orcamento_itens
    ADD CONSTRAINT orcamento_itens_pkey PRIMARY KEY (id);


--
-- Name: orcamentos orcamentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orcamentos
    ADD CONSTRAINT orcamentos_pkey PRIMARY KEY (id);


--
-- Name: ix_orcamento_itens_orcamento; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orcamento_itens_orcamento ON public.orcamento_itens USING btree (orcamento_id);


--
-- Name: ix_orcamentos_placa; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orcamentos_placa ON public.orcamentos USING btree (placa);


--
-- Name: ix_orcamentos_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ix_orcamentos_status ON public.orcamentos USING btree (status);


--
-- Name: orcamento_itens orcamento_itens_orcamento_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.orcamento_itens
    ADD CONSTRAINT orcamento_itens_orcamento_id_fkey FOREIGN KEY (orcamento_id) REFERENCES public.orcamentos(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict gowgarage

