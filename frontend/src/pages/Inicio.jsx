import { useRef, useState } from 'react';
import Marca from '../components/Marca';
import './Inicio.css';

const projetosDemonstrativos = [
  {
    titulo: 'Caminhos Acessíveis',
    categoria: 'Mobilidade e inclusão',
    imagem: '/img/projetos1.jpg',
    descricao: 'Propostas acadêmicas para tornar os espaços públicos mais acessíveis, promovendo inclusão e mobilidade.',
  },
  {
    titulo: 'Água para o Futuro',
    categoria: 'Sustentabilidade hídrica',
    imagem: '/img/projetos2.jpg',
    descricao: 'Ideias para incentivar o uso consciente da água e desenvolver soluções voltadas à sustentabilidade hídrica.',
  },
  {
    titulo: 'Recicla Comunidade',
    categoria: 'Gestão de resíduos',
    imagem: '/img/projetos3.jpg',
    descricao: 'Propostas para aprimorar a gestão de resíduos sólidos e incentivar práticas de coleta seletiva.',
  },
  {
    titulo: 'Horta Comunitária',
    categoria: 'Agricultura urbana',
    imagem: '/img/projetos4.jpg',
    descricao: 'Iniciativas de agricultura urbana, educação ambiental e sustentabilidade em espaços comunitários.',
  },
  {
    titulo: 'Educação Conectada',
    categoria: 'Inclusão digital',
    imagem: '/img/projetos5.jpg',
    descricao: 'Soluções acadêmicas voltadas à inclusão digital e ao acesso a recursos tecnológicos na educação.',
  },
  {
    titulo: 'Serviço Público Digital',
    categoria: 'Transformação pública',
    imagem: '/img/projetos6.jpg',
    descricao: 'Propostas para modernizar processos e facilitar o acesso da população aos serviços públicos.',
  },
];

function Inicio({ onEntrar }) {
  const [projetoSelecionado, setProjetoSelecionado] = useState(null);
  const [projetoAtivo, setProjetoAtivo] = useState(0);
  const trilhaRef = useRef(null);

  function navegarProjetos(direcao) {
    const trilha = trilhaRef.current;
    if (!trilha) return;
    const card = trilha.querySelector('.projeto-destaque-card');
    const deslocamento = card ? card.getBoundingClientRect().width + 18 : 340;
    trilha.scrollBy({ left: deslocamento * direcao, behavior: 'smooth' });
  }

  function atualizarIndicador() {
    const trilha = trilhaRef.current;
    if (!trilha) return;
    const card = trilha.querySelector('.projeto-destaque-card');
    if (!card) return;
    const largura = card.getBoundingClientRect().width + 18;
    setProjetoAtivo(Math.min(projetosDemonstrativos.length - 1, Math.max(0, Math.round(trilha.scrollLeft / largura))));
  }

  function irParaProjeto(indice) {
    const trilha = trilhaRef.current;
    if (!trilha) return;
    const card = trilha.querySelector('.projeto-destaque-card');
    const largura = card ? card.getBoundingClientRect().width + 18 : 340;
    trilha.scrollTo({ left: largura * indice, behavior: 'smooth' });
    setProjetoAtivo(indice);
  }

  return (
    <div className="pagina-inicial">
      <header className="inicio-header">
        <LinkMarca />
        <nav className="inicio-nav" aria-label="Navegação da página inicial">
          <a href="#inicio">Início</a>
          <a href="#projetos-destaque">Projetos</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#articulacao">Institucional</a>
          <a href="#contato">Contato</a>
          <button className="inicio-botao-entrar" onClick={onEntrar} type="button">Entrar</button>
        </nav>
      </header>

      <section className="inicio-hero" id="inicio">
        <div className="hero-imagem">
          <img src="/img/hero.jpg" alt="Estudantes universitários" />
        </div>
        <div className="hero-overlay" />
        <div className="hero-conteudo">
          <span className="hero-etiqueta">INOVAÇÃO · EDUCAÇÃO · CIDADE</span>
          <h1>
            <span className="hero-titulo-principal">A cidade apresenta o desafio.</span>
            <span className="hero-titulo-destaque">Você constrói o futuro.</span>
          </h1>
          <p>
            Conecte-se a problemas reais da cidade, forme sua equipe
            e transforme conhecimento acadêmico em soluções que fazem a diferença.
          </p>
          <div className="hero-acoes">
            <button onClick={onEntrar} className="hero-botao-principal" type="button">
              Conheça a plataforma <span aria-hidden="true">→</span>
            </button>
            <a href="#como-funciona" className="hero-botao-secundario">
              Descubra como funciona <span aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
        <div className="hero-indicador">
          <span>01</span>
          <div />
          <span>IDEIAS QUE TRANSFORMAM</span>
        </div>
      </section>

      <section className="inicio-como-funciona" id="como-funciona">
        <div className="secao-introducao">
          <span className="secao-etiqueta">IDEIAS EM MOVIMENTO</span>
          <h2>Do desafio à solução.<br /><span>Uma jornada colaborativa.</span></h2>
          <p>
            Aproximamos desafios públicos do conhecimento acadêmico,
            criando oportunidades para estudantes desenvolverem ideias,
            projetos e soluções para a sociedade.
          </p>
        </div>

        <div className="inicio-cards">
          {[
            ['conecte', 'COLABORAÇÃO', 'Conecte', 'Conheça desafios reais da cidade, encontre pessoas com interesses semelhantes e forme equipes.', '/img/conecte.jpg', 'Estudantes trabalhando juntos'],
            ['transforme', 'CONHECIMENTO', 'Transforme', 'Desenvolva propostas com orientação acadêmica, planejamento e conhecimento multidisciplinar.', '/img/transforme.jpg', 'Cidade e desenvolvimento'],
            ['construa', 'IMPACTO', 'Construa', 'Transforme ideias em projetos, acompanhe etapas e desenvolva soluções com potencial de impacto.', '/img/construa.jpg', 'Estudante desenvolvendo um projeto'],
          ].map((item, indice) => {
            const etiqueta = item[1];
            const titulo = item[2];
            const descricao = item[3];
            const imagem = item[4];
            const alt = item[5];
            return (
              <article className="inicio-card" key={titulo}>
                <div className="inicio-card-imagem">
                  <img src={imagem} alt={alt} />
                  <span className="card-numero">0{indice + 1}</span>
                </div>
                <div className="inicio-card-conteudo">
                  <span className="card-etiqueta">{etiqueta}</span>
                  <h3>{titulo}</h3>
                  <p>{descricao}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="projetos-destaque" id="projetos-destaque">
        <div className="projetos-destaque-cabecalho">
          <div>
            <span className="secao-etiqueta">PROJETOS DEMONSTRATIVOS</span>
            <h2>Projetos em destaque</h2>
          </div>
          <p>Conheça iniciativas acadêmicas que transformam desafios em possibilidades de solução.</p>
        </div>

        <div className="projetos-carrossel">
          <button
            aria-label="Projeto anterior"
            className="projeto-controle projeto-controle-anterior"
            onClick={() => navegarProjetos(-1)}
            type="button"
          >
            ←
          </button>

          <div
            className="projeto-trilha"
            onScroll={atualizarIndicador}
            ref={trilhaRef}
            role="region"
            aria-label="Projetos demonstrativos"
          >
            {projetosDemonstrativos.map((projeto) => (
              <article className="projeto-destaque-card" key={projeto.titulo}>
                <div className="projeto-destaque-imagem">
                  <img src={projeto.imagem} alt={projeto.titulo} />
                  <span>Demonstrativo</span>
                </div>
                <div className="projeto-destaque-conteudo">
                  <small>{projeto.categoria}</small>
                  <h3>{projeto.titulo}</h3>
                  <p>{projeto.descricao}</p>
                  <button onClick={() => setProjetoSelecionado(projeto)} type="button">
                    Conhecer projeto <span aria-hidden="true">→</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <button
            aria-label="Próximo projeto"
            className="projeto-controle projeto-controle-proximo"
            onClick={() => navegarProjetos(1)}
            type="button"
          >
            →
          </button>
        </div>

        <div className="projeto-indicadores" aria-label="Posição do carrossel">
          {projetosDemonstrativos.map((projeto, indice) => (
            <button
              aria-label={`Mostrar ${projeto.titulo}`}
              aria-current={projetoAtivo === indice ? 'true' : undefined}
              className={projetoAtivo === indice ? 'ativo' : ''}
              key={projeto.titulo}
              onClick={() => irParaProjeto(indice)}
              type="button"
            />
          ))}
        </div>
      </section>

      <section className="inicio-articulacao" id="articulacao">
        <div className="articulacao-cabecalho">
          <span className="secao-etiqueta">ARTICULAÇÃO INSTITUCIONAL</span>
          <h2>Articulação institucional</h2>
          <p>
            Instituições de referência para possíveis articulações entre ensino,
            gestão pública e desenvolvimento de soluções acadêmicas.
          </p>
        </div>
        <figure className="articulacao-imagem">
          <img
            src="/img/parcerias-logos.png"
            alt="Instituições e iniciativas de referência para articulação institucional"
          />
          <figcaption>
            Instituições de referência · Articulação institucional prevista · Sem parcerias formalizadas nesta etapa
          </figcaption>
        </figure>
      </section>

      <section className="inicio-participacao">
        <div className="participacao-conteudo">
          <span className="secao-etiqueta">FAÇA PARTE</span>
          <h2>Grandes ideias começam <span>com pessoas.</span></h2>
          <p>
            Seja estudante, professor ou representante público,
            existe um espaço para contribuir com a transformação
            de desafios em projetos.
          </p>
          <button onClick={onEntrar} className="participacao-botao" type="button">
            Acessar a plataforma <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>

      <footer className="inicio-footer" id="contato">
        <div className="footer-principal">
          <div className="footer-marca">
            <LinkMarca />
            <p>Conhecimento acadêmico conectado à transformação da sociedade.</p>
          </div>
          <div className="footer-links">
            <h4>Navegação</h4>
            <a href="#inicio">Início</a>
            <a href="#como-funciona">Como funciona</a>
            <a href="#projetos-destaque">Projetos</a>
            <a href="#contato">Contato</a>
          </div>
          <div className="footer-acesso">
            <h4>Faça parte</h4>
            <p>Acesse a plataforma e descubra possibilidades de colaboração.</p>
            <button onClick={onEntrar} type="button">Entrar no sistema →</button>
          </div>
          <div className="footer-contatos">
            <h4>Contato</h4>
            <a href="mailto:contato@estacaofuturo.com.br">✉ contato@estacaofuturo.com.br</a>
            <a href="https://wa.me/" target="_blank" rel="noreferrer">◉ WhatsApp</a>
            <a href="https://instagram.com/estacaofuturo" target="_blank" rel="noreferrer">◎ Instagram @estacaofuturo</a>
          </div>
        </div>
        <div className="footer-final">
          <span>© 2026 Estação Futuro</span>
          <span>Desafios públicos, soluções acadêmicas.</span>
        </div>
      </footer>

      {projetoSelecionado && (
        <div
          className="projeto-modal-fundo"
          onMouseDown={(evento) => {
            if (evento.target === evento.currentTarget) setProjetoSelecionado(null);
          }}
          role="presentation"
        >
          <section
            aria-labelledby="projeto-modal-titulo"
            aria-modal="true"
            className="projeto-modal"
            role="dialog"
          >
            <button
              aria-label="Fechar"
              className="projeto-modal-fechar"
              onClick={() => setProjetoSelecionado(null)}
              type="button"
            >
              ×
            </button>
            <img src={projetoSelecionado.imagem} alt={projetoSelecionado.titulo} />
            <div className="projeto-modal-conteudo">
              <span>PROJETO DEMONSTRATIVO</span>
              <small>{projetoSelecionado.categoria}</small>
              <h2 id="projeto-modal-titulo">{projetoSelecionado.titulo}</h2>
              <p>{projetoSelecionado.descricao}</p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function LinkMarca() {
  return (
    <a href="#inicio" className="inicio-logo" aria-label="Estação Futuro">
      <Marca />
    </a>
  );
}

export default Inicio;
