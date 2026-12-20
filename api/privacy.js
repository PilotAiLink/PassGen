// The policy lives on GitHub Pages (docs/privacy); this address stays for apps installed before 1.0.26
module.exports = (req, res) => {
  res.statusCode = 308
  res.setHeader('Location', 'https://mdeploys.github.io/PassGen/privacy/')
  res.end()
}
