// The r188 backend emits a queue.writeBuffer for each separated range.
// The backing store of a small UniformsGroup is authoritative, including
// padding. Upload it once rather than sending many tiny commands.
export function uniformWrites(backend) {
  const original = backend.updateBinding
  if (!backend.isWebGPUBackend || typeof original !== 'function') return
  backend.updateBinding = function (binding) {
    if (binding.isUniformsGroup && binding.updateRanges.length > 1 && binding.buffer.byteLength <= 4096) {
      const array = binding.buffer
      const buffer = this.get(binding).buffer
      if (buffer && array.byteLength <= buffer.size) {
        this.device.queue.writeBuffer(buffer, 0, array)
        return
      }
    }
    return original.call(this, binding)
  }
}
