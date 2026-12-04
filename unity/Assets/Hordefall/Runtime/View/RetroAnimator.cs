// RetroAnimator.cs — animação "choppy" travada em 12 FPS (estilo PS1/N64) com bom desempenho em WebGL.
//
// Como funciona: o componente Animator é desligado e avaliado à mão a cada 1/12 s (Animator.Update
// com o tempo acumulado). O personagem continua se MOVENDO a cada frame (física e transform em
// taxa cheia); só a POSE muda em degraus, que é o que dá o visual retrô.
//
// Desempenho:
//  - fora da tela (nenhum renderer visível), a pose não é avaliada;
//  - cada instância começa com uma fase aleatória, para que dezenas de inimigos não avaliem
//    todos no mesmo frame (pico de CPU);
//  - sem alocação por frame (hashes dos parâmetros em cache, nada de string/LINQ no Update).
//
// Uso: adicione no objeto que tem o Animator (o FBX do Renato). Os parâmetros do Animator
// Controller esperados são "Speed" (float) e "Grounded" (bool) — renomeie nos campos abaixo.

using UnityEngine;

namespace Hordefall.View
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(Animator))]
    public class RetroAnimator : MonoBehaviour
    {
        [Tooltip("Quadros de animação por segundo (12 = choppy retrô). 0 = suave, sem travar.")]
        [Range(0, 60)] public int animationFps = 12;

        [Tooltip("Valor global que sobrepõe animationFps em todas as instâncias (-1 = usar o de cada um).")]
        public static int GlobalFps = -1;

        [Tooltip("Não avalia a pose quando nenhum renderer do personagem está visível.")]
        public bool cullWhenInvisible = true;

        [Header("Parâmetros do Animator Controller")]
        public string speedParam = "Speed";
        public string groundedParam = "Grounded";

        Animator _animator;
        Renderer[] _renderers;
        float _accum;
        int _speedHash, _groundedHash;
        bool _hasSpeed, _hasGrounded;

        void Awake()
        {
            _animator = GetComponent<Animator>();
            _renderers = GetComponentsInChildren<Renderer>(true);
            _animator.applyRootMotion = false;
            // a pose de quem está fora da tela não importa; a de quem está na tela é avaliada por nós
            _animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            _speedHash = Animator.StringToHash(speedParam);
            _groundedHash = Animator.StringToHash(groundedParam);
            foreach (var p in _animator.parameters)
            {
                if (p.nameHash == _speedHash && p.type == AnimatorControllerParameterType.Float) _hasSpeed = true;
                if (p.nameHash == _groundedHash && p.type == AnimatorControllerParameterType.Bool) _hasGrounded = true;
            }
            // espalha as avaliações entre os frames
            _accum = Random.value / Mathf.Max(1, EffectiveFps);
        }

        void OnEnable()
        {
            // desliga a atualização automática: a partir daqui só nós chamamos Animator.Update
            _animator.enabled = false;
            _animator.Rebind();
            _animator.Update(0f);
        }

        void OnDisable()
        {
            if (_animator != null) _animator.enabled = true;
        }

        int EffectiveFps => GlobalFps >= 0 ? GlobalFps : animationFps;

        /// <summary>Alimenta o Animator Controller (chame do seu script de movimento).</summary>
        public void SetLocomotion(float speed, bool grounded)
        {
            if (_hasSpeed) _animator.SetFloat(_speedHash, speed);
            if (_hasGrounded) _animator.SetBool(_groundedHash, grounded);
        }

        /// <summary>Dispara um trigger (pulo, ataque...).</summary>
        public void Trigger(int triggerHash) => _animator.SetTrigger(triggerHash);

        void LateUpdate()
        {
            _accum += Time.deltaTime;
            int fps = EffectiveFps;

            if (fps <= 0)
            {
                // modo suave (para comparar)
                _animator.Update(_accum);
                _accum = 0f;
                return;
            }

            float step = 1f / fps;
            if (_accum < step) return;

            if (cullWhenInvisible && !AnyVisible())
            {
                // consome o tempo sem avaliar: quando voltar à tela, a animação segue de onde estaria
                _accum %= step;
                return;
            }

            // avança exatamente o tempo acumulado (em múltiplos do passo): a velocidade da animação
            // continua correta, só a pose fica em degraus de 1/12 s
            float advance = _accum - (_accum % step);
            _accum -= advance;
            _animator.Update(advance);
        }

        bool AnyVisible()
        {
            for (int i = 0; i < _renderers.Length; i++)
                if (_renderers[i] != null && _renderers[i].isVisible) return true;
            return false;
        }
    }
}
