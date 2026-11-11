/**
 * 视频列表。Web 只播放 sourceUrl。
 */
import { defineComponent, ref } from 'vue';
import { answerPartProps } from './answerPart';

const VideoBlock = defineComponent({
  name: 'VideoBlock',
  props: answerPartProps,
  setup(props) {
    const playing = ref('');
    return () => {
      const block = props.block;
      if (block.kind !== 'video') return null;
      return (
        <div class="vf-videos">
          {block.items.map((item, index) => (
            <div class="vf-video" key={`${item.sourceUrl}-${index}`}>
              <button
                type="button"
                onClick={() => {
                  if (!item.sourceUrl) {
                    props.notify('没有可播放的地址');
                    return;
                  }
                  playing.value = item.sourceUrl;
                }}
              >
                {item.cover ? <img src={item.cover} alt="" /> : null}
                <span>{item.title || '视频'}</span>
              </button>
              {playing.value && playing.value === item.sourceUrl ? (
                <video src={item.sourceUrl} controls autoplay />
              ) : null}
            </div>
          ))}
        </div>
      );
    };
  }
});

export default VideoBlock;
